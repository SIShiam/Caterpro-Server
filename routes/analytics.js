import express from 'express';
import { db } from '../db.js';
import { auth, wrap } from '../middleware/auth.js';

const router = express.Router();
const bookings = db.collection('bookings');
const packages = db.collection('packages');
const transactions = db.collection('transactions');
const users = db.collection('user');

async function aggregateBookings(matchFilter) {
  const [statusDist, monthlyRev, popularPkgs] = await Promise.all([
    bookings.aggregate([
      { $match: matchFilter },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]).toArray(),
    transactions.aggregate([
      { $match: { ...(matchFilter.managerId ? { managerId: matchFilter.managerId } : {}), status: 'Paid' } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, revenue: { $sum: '$amount' }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]).toArray(),
    bookings.aggregate([
      { $match: matchFilter },
      { $group: { _id: '$package.name', bookings: { $sum: 1 }, revenue: { $sum: '$total' } } },
      { $sort: { bookings: -1 } },
      { $limit: 5 },
    ]).toArray(),
  ]);
  return { statusDistribution: statusDist, monthlyRevenue: monthlyRev, popularPackages: popularPkgs };
}

router.get('/customer', auth('customer'), wrap(async (req, res) => {
  const id = req.user.id;
  const [counts, paidAgg] = await Promise.all([
    bookings.aggregate([
      { $match: { customerId: id } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]).toArray(),
    transactions.aggregate([
      { $match: { customerId: id, status: 'Paid' } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]).toArray(),
  ]);
  const map = Object.fromEntries(counts.map(c => [c._id, c.count]));
  const totalBookings = counts.reduce((s, c) => s + c.count, 0);
  res.json({
    totalBookings,
    pending: map.Pending || 0,
    confirmed: map.Confirmed || 0,
    completed: map.Completed || 0,
    totalPaid: paidAgg[0]?.total || 0,
  });
}));

router.get('/manager', auth('manager'), wrap(async (req, res) => {
  const id = req.user.id;
  const [totalPackages, agg, revAgg, awaitingCount] = await Promise.all([
    packages.countDocuments({ managerId: id, deleted: { $ne: true } }),
    aggregateBookings({ managerId: id }),
    transactions.aggregate([
      { $match: { managerId: id, status: 'Paid' } },
      { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]).toArray(),
    bookings.countDocuments({ managerId: id, status: 'Completed', paymentStatus: { $ne: 'Paid' } }),
  ]);
  const map = Object.fromEntries(agg.statusDistribution.map(c => [c._id, c.count]));
  const totalBookings = agg.statusDistribution.reduce((s, c) => s + c.count, 0);
  res.json({
    totalPackages,
    totalBookings,
    confirmed: map.Confirmed || 0,
    completed: map.Completed || 0,
    awaitingPaymentCount: awaitingCount,
    totalRevenue: revAgg[0]?.total || 0,
    successfulTransactions: revAgg[0]?.count || 0,
    ...agg,
  });
}));

router.get('/admin', auth('admin'), wrap(async (req, res) => {
  const [userCounts, totalPackages, agg, revAgg] = await Promise.all([
    users.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]).toArray(),
    packages.countDocuments({ deleted: { $ne: true } }),
    aggregateBookings({}),
    transactions.aggregate([
      { $match: { status: 'Paid' } },
      { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]).toArray(),
  ]);
  const uMap = Object.fromEntries(userCounts.map(u => [u._id || 'customer', u.count]));
  const bMap = Object.fromEntries(agg.statusDistribution.map(c => [c._id, c.count]));
  const totalBookings = agg.statusDistribution.reduce((s, c) => s + c.count, 0);
  res.json({
    totalCustomers: uMap.customer || 0,
    totalManagers: uMap.manager || 0,
    totalPackages,
    totalBookings,
    completedEvents: bMap.Completed || 0,
    totalRevenue: revAgg[0]?.total || 0,
    ...agg,
  });
}));

export default router;
