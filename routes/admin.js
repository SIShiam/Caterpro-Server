import express from 'express';
import { db } from '../db.js';
import { auth, fail, oid, wrap } from '../middleware/auth.js';

const router = express.Router();
const users = db.collection('user');
const packages = db.collection('packages');
const categories = db.collection('categories');
const bookings = db.collection('bookings');
const transactions = db.collection('transactions');

router.use(auth('admin'));

router.get('/users', wrap(async (req, res) => {
  const { role, q } = req.query;
  const filter = {};
  if (role) filter.role = String(role);
  if (q) {
    const rx = { $regex: String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    filter.$or = [{ name: rx }, { email: rx }];
  }
  const list = await users.find(filter).sort({ createdAt: -1 }).toArray();
  res.json(list);
}));

router.patch('/users/:id', wrap(async (req, res) => {
  const id = oid(req.params.id);
  if (!id) return fail(res, 400, 'Invalid user ID.');
  const update = {};
  if (['customer', 'manager', 'admin'].includes(req.body.role)) update.role = req.body.role;
  if (typeof req.body.active === 'boolean') update.active = req.body.active;
  if (!Object.keys(update).length) return fail(res, 400, 'Nothing valid to update.');
  const r = await users.updateOne({ _id: id }, { $set: update });
  r.matchedCount ? res.json({ ok: true }) : fail(res, 404, 'User not found.');
}));

router.get('/packages', wrap(async (req, res) => {
  const { q, category } = req.query;
  const filter = { deleted: { $ne: true } };
  if (q) filter.name = { $regex: String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  if (category) filter.category = String(category);
  res.json(await packages.find(filter).sort({ _id: -1 }).toArray());
}));

router.patch('/packages/:id', wrap(async (req, res) => {
  const id = oid(req.params.id);
  if (!id) return fail(res, 400, 'Invalid package ID.');
  const { name, description, category, price, minGuests, image, hidden } = req.body;
  const update = {};
  if (name !== undefined) update.name = String(name).trim();
  if (description !== undefined) update.description = String(description).trim();
  if (category !== undefined) update.category = String(category).trim();
  if (price !== undefined) update.price = Number(price);
  if (minGuests !== undefined) update.minGuests = Number(minGuests);
  if (image !== undefined) update.image = String(image).trim();
  if (typeof hidden === 'boolean') update.hidden = hidden;
  const r = await packages.updateOne({ _id: id }, { $set: update });
  r.matchedCount ? res.json({ ok: true }) : fail(res, 404, 'Package not found.');
}));

router.delete('/packages/:id', wrap(async (req, res) => {
  const id = oid(req.params.id);
  if (!id) return fail(res, 400, 'Invalid package ID.');
  const r = await packages.updateOne({ _id: id }, { $set: { deleted: true } });
  r.matchedCount ? res.json({ ok: true }) : fail(res, 404, 'Package not found.');
}));

router.post('/categories', wrap(async (req, res) => {
  const { name, description, image } = req.body;
  if (!name?.trim()) return fail(res, 400, 'Category name is required.');
  const doc = { name: name.trim(), description: description?.trim() || '', image: image?.trim() || '', createdAt: new Date() };
  const { insertedId } = await categories.insertOne(doc);
  res.status(201).json({ ...doc, _id: insertedId });
}));

router.patch('/categories/:id', wrap(async (req, res) => {
  const id = oid(req.params.id);
  if (!id) return fail(res, 400, 'Invalid category ID.');
  const update = {};
  if (req.body.name?.trim()) update.name = req.body.name.trim();
  if (req.body.description !== undefined) update.description = String(req.body.description).trim();
  if (req.body.image !== undefined) update.image = String(req.body.image).trim();
  const r = await categories.updateOne({ _id: id }, { $set: update });
  r.matchedCount ? res.json({ ok: true }) : fail(res, 404, 'Category not found.');
}));

router.delete('/categories/:id', wrap(async (req, res) => {
  const id = oid(req.params.id);
  if (!id) return fail(res, 400, 'Invalid category ID.');
  const r = await categories.deleteOne({ _id: id });
  r.deletedCount ? res.json({ ok: true }) : fail(res, 404, 'Category not found.');
}));

router.get('/bookings', wrap(async (req, res) => {
  const { q, status, paymentStatus, managerId } = req.query;
  const filter = {};
  if (q) filter.customerName = { $regex: String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  if (status) filter.status = String(status);
  if (paymentStatus) filter.paymentStatus = String(paymentStatus);
  if (managerId) filter.managerId = String(managerId);
  res.json(await bookings.find(filter).sort({ createdAt: -1 }).toArray());
}));

router.patch('/bookings/:id/status', wrap(async (req, res) => {
  const id = oid(req.params.id);
  if (!id) return fail(res, 400, 'Invalid booking ID.');
  if (req.body.status !== 'Completed') return fail(res, 400, 'Admins can only mark bookings as Completed.');

  const booking = await bookings.findOne({ _id: id });
  if (!booking) return fail(res, 404, 'Booking not found.');
  if (['Completed', 'Cancelled', 'Rejected'].includes(booking.status)) {
    return fail(res, 409, `This booking is already ${booking.status.toLowerCase()}.`);
  }

  const completedAt = new Date();
  const result = await bookings.updateOne(
    { _id: id, status: booking.status },
    { $set: { status: 'Completed', completedAt, completedBy: req.user.id } },
  );
  if (!result.modifiedCount) return fail(res, 409, 'Booking changed. Refresh and try again.');
  res.json({ ok: true, status: 'Completed', completedAt });
}));

router.get('/transactions', wrap(async (req, res) => {
  const { status } = req.query;
  const filter = status ? { status: String(status) } : {};
  res.json(await transactions.find(filter).sort({ createdAt: -1 }).toArray());
}));

export default router;
