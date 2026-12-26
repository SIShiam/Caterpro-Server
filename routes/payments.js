import express from 'express';
import Stripe from 'stripe';
import { db } from '../db.js';
import { auth, fail, oid, wrap } from '../middleware/auth.js';

const router = express.Router();
const bookings = db.collection('bookings');
const transactions = db.collection('transactions');

function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error('Stripe is not configured.');
  return new Stripe(process.env.STRIPE_SECRET_KEY);
}

router.post('/create-checkout-session', auth('customer'), wrap(async (req, res) => {
  const b = await bookings.findOne({ _id: oid(req.body.bookingId), customerId: req.user.id });
  if (!b) return fail(res, 404, 'Booking not found.');
  if (b.status !== 'Completed') return fail(res, 400, 'Payment is only available after the event is marked Completed.');
  if (b.paymentStatus === 'Paid') return fail(res, 400, 'This booking has already been paid.');

  const existingPaid = await transactions.findOne({ bookingId: b._id.toString(), status: 'Paid' });
  if (existingPaid) return fail(res, 400, 'Payment already recorded for this booking.');

  const origin = process.env.CLIENT_URL || 'http://localhost:3000';
  const stripe = getStripe();
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    payment_method_types: ['card'],
    line_items: [{
      price_data: {
        currency: 'bdt',
        product_data: {
          name: b.package.name,
          description: `${b.guests} guests · ${b.eventType} (${b.date})`,
        },
        unit_amount: Math.round(Number(b.total) * 100),
      },
      quantity: 1,
    }],
    metadata: {
      bookingId: b._id.toString(),
      customerId: req.user.id,
      managerId: b.managerId,
    },
    success_url: `${origin}/dashboard/customer/bookings/${b._id}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/dashboard/customer/bookings/${b._id}?cancelled=1`,
  });

  res.json({ url: session.url, sessionId: session.id });
}));

router.post('/verify', auth('customer'), wrap(async (req, res) => {
  const { sessionId, bookingId } = req.body;
  if (!sessionId || !bookingId) return fail(res, 400, 'Missing payment session details.');

  const b = await bookings.findOne({ _id: oid(bookingId), customerId: req.user.id });
  if (!b) return fail(res, 404, 'Booking not found.');
  if (b.status !== 'Completed') return fail(res, 400, 'Booking must be completed before payment.');

  const existing = await transactions.findOne({ bookingId: b._id.toString(), status: 'Paid' });
  if (existing) return res.json({ ok: true, transaction: existing });

  const stripe = getStripe();
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (session.payment_status !== 'paid' || session.metadata?.bookingId !== b._id.toString()) {
    return fail(res, 400, 'Payment could not be verified.');
  }

  const tx = {
    transactionId: session.payment_intent?.toString() || session.id,
    stripeSessionId: session.id,
    bookingId: b._id.toString(),
    customerId: b.customerId,
    customerName: b.customerName,
    managerId: b.managerId,
    packageName: b.package.name,
    amount: b.total,
    method: 'Stripe',
    status: 'Paid',
    createdAt: new Date(),
  };

  await transactions.insertOne(tx);
  await bookings.updateOne({ _id: b._id }, { $set: { paymentStatus: 'Paid', paidAt: new Date(), transactionId: tx.transactionId } });
  res.json({ ok: true, transaction: tx });
}));

router.get('/', auth('customer', 'manager', 'admin'), wrap(async (req, res) => {
  const { role, id } = req.user;
  const filter = role === 'admin' ? {} : role === 'manager' ? { managerId: id } : { customerId: id };
  const [txs, awaiting] = await Promise.all([
    transactions.find(filter).sort({ createdAt: -1 }).toArray(),
    bookings.find({ ...filter, status: 'Completed', paymentStatus: { $ne: 'Paid' } }).sort({ createdAt: -1 }).toArray(),
  ]);
  res.json({ transactions: txs, awaitingPayment: awaiting });
}));

export default router;
