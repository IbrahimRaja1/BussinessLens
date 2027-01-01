import { verifyAccessToken } from '../jwt.js';
import { unauthorized, forbidden } from '../errors.js';
import { getDb, COLLECTIONS } from '../../db/index.js';

export async function requireAuth(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
    if (!token) {
      return next(unauthorized('Missing Bearer authentication token.', 'TOKEN_MISSING'));
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch (err) {
      if (err?.name === 'TokenExpiredError') {
        return next(unauthorized('Session has expired. Please log in again.', 'TOKEN_EXPIRED'));
      }
      return next(unauthorized('Invalid authentication token.', 'TOKEN_INVALID'));
    }

    const db = getDb();
    const user = await db.findById(COLLECTIONS.USERS, payload.sub);
    if (!user) {
      return next(unauthorized('User account no longer exists.', 'USER_NOT_FOUND'));
    }

    req.user = {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(unauthorized());
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(forbidden('Insufficient role permissions for this action.'));
    }
    return next();
  };
}
