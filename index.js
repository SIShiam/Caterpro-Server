import express from 'express';
import cors from 'cors';
import { db } from './db.js';
import { auth, fail, oid, wrap } from './middleware/auth.js';
import paymentsRouter from './routes/payments.js';
import adminRouter from './routes/admin.js';
import analyticsRouter from './routes/analytics.js';
import aiRouter from './routes/ai.js';

const app = express();
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:3000').split(',').map(s => s.trim());
app.use(cors({ origin: allowedOrigins, credentials: true }), express.json());

const packages = db.collection('packages');
const bookings = db.collection('bookings');
const categories = db.collection('categories');
const reviews = db.collection('reviews');
const users = db.collection('user');

const DEFAULT_CATEGORIES = [
  { name: 'Wedding', description: 'Traditional feasts, holud buffets, and banquet service for weddings.' },
  { name: 'Corporate', description: 'Office lunch boxes, executive meetings, and conference catering.' },
  { name: 'Birthday', description: 'Vibrant party spreads, finger foods, and celebration menus.' },
  { name: 'Outdoor', description: 'Garden gatherings, picnics, and open-air event catering.' },
  { name: 'Family', description: 'Warm home-style feasts for family reunions and milestones.' },
  { name: 'Engagement', description: 'Elegant menus for engagements and anniversaries.' },
  { name: 'Graduation', description: 'Buffets and snacks for graduation celebrations.' },
  { name: 'Baby Shower', description: 'Brunch, desserts, and light bites for baby showers.' },
  { name: 'Religious & Community', description: 'Meal service for community and religious gatherings.' },
  { name: 'Picnic', description: 'Portable meals and fresh snacks for outdoor groups.' },
];

app.get('/', (req, res) => res.send('CaterPro API is running'));

app.get('/api/categories', wrap(async (req, res) => {
  let list = await categories.find().sort({ name: 1 }).toArray();
  if (!list.length) {
    await categories.insertMany(DEFAULT_CATEGORIES.map(c => ({ ...c, image: '', createdAt: new Date() })));
    list = await categories.find().sort({ name: 1 }).toArray();
  }
  res.json(list);
}));

app.get('/api/reviews', wrap(async (req, res) => {
  const list = await reviews.find().sort({ createdAt: -1 }).limit(12).toArray();
  res.json(list);
}));

app.post('/api/reviews', auth('customer'), wrap(async (req, res) => {
  const { bookingId, rating, comment } = req.body;
  const numRating = Number(rating);
  if (!numRating || numRating < 1 || numRating > 5) return fail(res, 400, 'Rating must be between 1 and 5.');
  if (!comment?.trim()) return fail(res, 400, 'Please write a short review.');
  const b = await bookings.findOne({ _id: oid(bookingId), customerId: req.user.id });
  if (!b) return fail(res, 404, 'Booking not found.');
  if (b.status !== 'Completed') return fail(res, 400, 'You can only review completed events.');
  const existing = await reviews.findOne({ bookingId: b._id.toString() });
  if (existing) return fail(res, 400, 'You already reviewed this booking.');

  const doc = {
    bookingId: b._id.toString(),
    packageId: b.package.id?.toString(),
    packageName: b.package.name,
    customerId: req.user.id,
    customerName: req.user.name,
    guests: b.guests,
    rating: numRating,
    comment: comment.trim(),
    createdAt: new Date(),
  };
  const { insertedId } = await reviews.insertOne(doc);
  res.status(201).json({ ...doc, _id: insertedId });
}));

app.get('/api/profile', auth('customer', 'manager', 'admin'), wrap(async (req, res) => {
  const u = await users.findOne({ _id: oid(req.user.id) });
  if (!u) return fail(res, 404, 'User not found.');
  res.json(u);
}));

app.patch('/api/profile', auth('customer', 'manager', 'admin'), wrap(async (req, res) => {
  const allowed = ['name', 'image', 'phone', 'businessName', 'businessDescription', 'address', 'businessImage'];
  const update = {};
  for (const k of allowed) {
    if (req.body[k] !== undefined) update[k] = String(req.body[k]).trim();
  }
  if (!Object.keys(update).length) return fail(res, 400, 'No fields to update.');
  await users.updateOne({ _id: oid(req.user.id) }, { $set: update });
  res.json({ ok: true });
}));

app.get('/api/packages', wrap(async (req, res) => {
  const { q, category, min, max, minGuests, maxGuests, sort } = req.query;
  const filter = { deleted: { $ne: true }, hidden: { $ne: true } };
  if (q) {
    const search = { $regex: String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    filter.$or = [{ name: search }, { description: search }, { category: search }, { 'menu.name': search }, { 'menu.category': search }];
  }
  if (category) filter.category = String(category);
  if (min || max) filter.price = { ...(min && { $gte: +min }), ...(max && { $lte: +max }) };
  if (minGuests || maxGuests) filter.minGuests = { ...(minGuests && { $gte: +minGuests }), ...(maxGuests && { $lte: +maxGuests }) };
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(24, Math.max(1, parseInt(req.query.limit) || 9));
  const order = sort === 'low' ? { price: 1 } : sort === 'high' ? { price: -1 } : { _id: -1 };
  const [items, total] = await Promise.all([
    packages.find(filter).sort(order).skip((page - 1) * limit).limit(limit).toArray(),
    packages.countDocuments(filter),
  ]);
  res.json({ items, total, pages: Math.ceil(total / limit) });
}));

app.get('/api/packages/:id', wrap(async (req, res) => {
  const item = await packages.findOne({ _id: oid(req.params.id), deleted: { $ne: true } });
  if (!item) return fail(res, 404, 'Package not found.');
  const mgr = item.managerId ? await users.findOne({ _id: oid(item.managerId) }, { projection: { name: 1, businessName: 1, businessDescription: 1, address: 1, phone: 1, businessImage: 1 } }) : null;
  res.json({ ...item, manager: mgr });
}));

app.get('/api/manager/packages', auth('manager'), wrap(async (req, res) => {
  res.json(await packages.find({ managerId: req.user.id, deleted: { $ne: true } }).sort({ _id: -1 }).toArray());
}));

app.post('/api/manager/packages', auth('manager'), wrap(async (req, res) => {
  const { name, description, category, image, additionalInfo, menu } = req.body;
  const price = Number(req.body.price);
  const minGuests = Number(req.body.minGuests);
  if (!name?.trim() || !category?.trim() || !description?.trim()) {
    return fail(res, 400, 'Name, category, and description are required.');
  }
  if (!Number.isFinite(price) || price <= 0) return fail(res, 400, 'Price must be greater than 0.');
  if (!Number.isInteger(minGuests) || minGuests < 1) return fail(res, 400, 'Minimum guests must be at least 1.');
  const cleanMenu = Array.isArray(menu)
    ? menu.filter(m => m?.name?.trim()).map(m => ({
        name: m.name.trim(),
        category: m.category?.trim() || 'Main course',
        description: m.description?.trim() || '',
        image: m.image?.trim() || '',
      }))
    : [];
  const doc = {
    name: name.trim(),
    description: description.trim(),
    category: category.trim(),
    image: image?.trim() || '',
    additionalInfo: additionalInfo?.trim() || '',
    price,
    minGuests,
    menu: cleanMenu,
    managerId: req.user.id,
    createdAt: new Date(),
  };
  const { insertedId } = await packages.insertOne(doc);
  res.status(201).json({ ...doc, _id: insertedId });
}));

app.patch('/api/manager/packages/:id', auth('manager'), wrap(async (req, res) => {
  const id = oid(req.params.id);
  const existing = await packages.findOne({ _id: id, managerId: req.user.id, deleted: { $ne: true } });
  if (!existing) return fail(res, 404, 'Package not found.');
  const { name, description, category, image, additionalInfo, menu } = req.body;
  const update = {};
  if (name !== undefined) update.name = String(name).trim();
  if (description !== undefined) update.description = String(description).trim();
  if (category !== undefined) update.category = String(category).trim();
  if (image !== undefined) update.image = String(image).trim();
  if (additionalInfo !== undefined) update.additionalInfo = String(additionalInfo).trim();
  if (req.body.price !== undefined) update.price = Number(req.body.price);
  if (req.body.minGuests !== undefined) update.minGuests = Number(req.body.minGuests);
  if (Array.isArray(menu)) {
    update.menu = menu.filter(m => m?.name?.trim()).map(m => ({
      name: m.name.trim(),
      category: m.category?.trim() || 'Main course',
      description: m.description?.trim() || '',
      image: m.image?.trim() || '',
    }));
  }
  await packages.updateOne({ _id: id }, { $set: update });
  res.json({ ok: true });
}));

app.delete('/api/manager/packages/:id', auth('manager'), wrap(async (req, res) => {
  const id = oid(req.params.id);
  const r = await packages.updateOne({ _id: id, managerId: req.user.id }, { $set: { deleted: true } });
  r.matchedCount ? res.json({ ok: true }) : fail(res, 404, 'Package not found.');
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
    eventType: eventType.trim(), date, location: location.trim(), notes: notes?.trim() || '',
    guests, total: pkg.price * guests,
    status: 'Pending', paymentStatus: 'Pending', createdAt: new Date(),
  });
  res.status(201).json({ id: insertedId });
}));

app.get('/api/bookings', auth('customer', 'manager', 'admin'), wrap(async (req, res) => {
  const { role, id } = req.user;
  const filter = role === 'admin' ? {} : role === 'manager' ? { managerId: id } : { customerId: id };
  res.json(await bookings.find(filter).sort({ createdAt: -1 }).toArray());
}));

app.get('/api/bookings/:id', auth('customer', 'manager', 'admin'), wrap(async (req, res) => {
  const { role, id } = req.user;
  const filter = { _id: oid(req.params.id) };
  if (role === 'customer') filter.customerId = id;
  if (role === 'manager') filter.managerId = id;
  const b = await bookings.findOne(filter);
  b ? res.json(b) : fail(res, 404, 'Booking not found.');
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

app.use('/api/payments', paymentsRouter);
app.use('/api/admin', adminRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/ai', aiRouter);

app.use((err, req, res, next) => { console.error(err); fail(res, 500, 'Something went wrong.'); });
if (!process.env.VERCEL) app.listen(process.env.PORT || 5000, () => console.log('API on 5000'));
export default app;
