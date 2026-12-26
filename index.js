import express from 'express';
import cors from 'cors';
import { ObjectId } from 'mongodb';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { db } from './db.js';

const app = express();
const CLIENT = process.env.CLIENT_URL;
app.use(cors({ origin: CLIENT }), express.json());
const JWKS = createRemoteJWKSet(new URL(`${CLIENT}/api/auth/jwks`));
const packages = db.collection('packages');
const bookings = db.collection('bookings');
const wrap = fn => (req, res, next) => fn(req, res).catch(next);
const fail = (res, code, message) => res.status(code).json({ message });
const oid = v => (ObjectId.isValid(v) ? new ObjectId(v) : null);

const auth = (...roles) => async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    const { payload } = await jwtVerify(token, JWKS, { issuer: CLIENT, audience: CLIENT });
    if (!roles.includes(payload.role)) return fail(res, 403, 'You do not have access to this.');
    req.user = payload;
    next();
  } catch { fail(res, 401, 'Please log in again.'); }
};

app.get('/', (req, res) => res.send('CaterPro API is running'));

app.get('/api/packages', wrap(async (req, res) => {
  const { q, category, min, max, sort } = req.query;
  const filter = { deleted: { $ne: true } };
  if (q) filter.name = { $regex: String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  if (category) filter.category = String(category);
  if (min || max) filter.price = { ...(min && { $gte: +min }), ...(max && { $lte: +max }) };
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const order = sort === 'low' ? { price: 1 } : sort === 'high' ? { price: -1 } : { _id: -1 };
  const [items, total] = await Promise.all([
    packages.find(filter).sort(order).skip((page - 1) * 9).limit(9).toArray(),
    packages.countDocuments(filter),
  ]);
  res.json({ items, total, pages: Math.ceil(total / 9) });
}));

app.get('/api/packages/:id', wrap(async (req, res) => {
  const item = await packages.findOne({ _id: oid(req.params.id), deleted: { $ne: true } });
  item ? res.json(item) : fail(res, 404, 'Package not found.');
}));

app.post('/api/bookings', auth('customer'), wrap(async (req, res) => {
  const { packageId, eventType, date, location, notes } = req.body;
  const guests = Number(req.body.guests);
  const pkg = await packages.findOne({ _id: oid(packageId), deleted: { $ne: true } });
  if (!pkg) return fail(res, 404, 'Package not found.');
  if (!eventType?.trim() || !location?.trim()) return fail(res, 400, 'Event type and location are required.');
  if (!Number.isInteger(guests) || guests < pkg.minGuests) return fail(res, 400, `At least ${pkg.minGuests} guests are required.`);
  if (!(new Date(date) > new Date())) return fail(res, 400, 'Choose a future date.');
  const { insertedId } = await bookings.insertOne({
    customerId: req.user.id, customerName: req.user.name, managerId: pkg.managerId,
    package: { id: pkg._id, name: pkg.name, price: pkg.price, menu: pkg.menu },
    eventType, date, location, notes, guests, total: pkg.price * guests,
    status: 'Pending', paymentStatus: 'Pending', createdAt: new Date(),
  });
  res.status(201).json({ id: insertedId });
}));

app.get('/api/bookings', auth('customer', 'manager', 'admin'), wrap(async (req, res) => {
  const { role, id } = req.user;
  const filter = role === 'admin' ? {} : role === 'manager' ? { managerId: id } : { customerId: id };
  res.json(await bookings.find(filter).sort({ createdAt: -1 }).toArray());
}));

const NEXT = {
  manager: { Pending: ['Confirmed', 'Rejected'], Confirmed: ['Preparation'], Preparation: ['In Progress'], 'In Progress': ['Completed'] },
  customer: { Pending: ['Cancelled'] },
};
app.patch('/api/bookings/:id/status', auth('customer', 'manager'), wrap(async (req, res) => {
  const owner = req.user.role === 'manager' ? 'managerId' : 'customerId';
  const b = await bookings.findOne({ _id: oid(req.params.id), [owner]: req.user.id });
  if (!b) return fail(res, 404, 'Booking not found.');
  if (!NEXT[req.user.role][b.status]?.includes(req.body.status)) return fail(res, 400, 'That status change is not allowed.');
  const r = await bookings.updateOne({ _id: b._id, status: b.status }, { $set: { status: req.body.status } });
  r.modifiedCount ? res.json({ ok: true }) : fail(res, 409, 'Booking changed. Refresh and try again.');
}));

app.use((err, req, res, next) => { console.error(err); fail(res, 500, 'Something went wrong.'); });
if (!process.env.VERCEL) app.listen(5000, () => console.log('API on 5000'));
export default app;
