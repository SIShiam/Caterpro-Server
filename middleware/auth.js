import { createRemoteJWKSet, jwtVerify } from 'jose';
import { ObjectId } from 'mongodb';
import { db } from '../db.js';

const CLIENT = process.env.CLIENT_URL || 'http://localhost:3000';
const JWKS = createRemoteJWKSet(new URL(`${CLIENT}/api/auth/jwks`));

export const wrap = fn => (req, res, next) => fn(req, res).catch(next);
export const fail = (res, code, message) => res.status(code).json({ message });
export const oid = v => (ObjectId.isValid(v) ? new ObjectId(v) : null);

export const auth = (...roles) => async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return fail(res, 401, 'Please log in again.');
    const { payload } = await jwtVerify(token, JWKS, { issuer: CLIENT, audience: CLIENT });
    const dbUser = await db.collection('user').findOne({ _id: oid(payload.id) });
    if (dbUser && dbUser.active === false) {
      return fail(res, 403, 'Your account has been deactivated.');
    }
    const effectiveRole = dbUser?.role || payload.role || 'customer';
    if (roles.length && !roles.includes(effectiveRole)) {
      return fail(res, 403, 'You do not have access to this.');
    }
    req.user = { ...payload, role: effectiveRole, name: dbUser?.name || payload.name };
    next();
  } catch {
    fail(res, 401, 'Please log in again.');
  }
};
