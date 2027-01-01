import { z } from 'zod';
import { Router } from 'express';
import { USER_ROLES } from '@businesslens/shared';
import { getDb, COLLECTIONS } from '../../db/index.js';
import { hashPassword, verifyPassword } from '../../core/crypto.js';
import { signAccessToken } from '../../core/jwt.js';
import { conflict, unauthorized } from '../../core/errors.js';
import { asyncHandler } from '../../core/middleware/asyncHandler.js';
import { validate } from '../../core/middleware/validate.js';
import { requireAuth } from '../../core/middleware/auth.js';

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80),
  email: z.string().trim().toLowerCase().email('Please provide a valid email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
  role: z.enum([USER_ROLES.SELLER, USER_ROLES.RESEARCHER]).optional().default(USER_ROLES.SELLER),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please provide a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

function sanitizeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

export const authRouter = Router();

authRouter.post(
  '/register',
  validate(registerSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { name, email, password, role } = req.body;

    const existing = await db.findOne(COLLECTIONS.USERS, { email });
    if (existing) {
      throw conflict('An account with this email already exists.', 'EMAIL_IN_USE');
    }

    const passwordHash = await hashPassword(password);
    const user = await db.insertOne(COLLECTIONS.USERS, { name, email, passwordHash, role });
    const token = signAccessToken({ sub: user._id, role: user.role, email: user.email });
    res.status(201).json({ success: true, data: { token, user: sanitizeUser(user) } });
  }),
);

authRouter.post(
  '/login',
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { email, password } = req.body;

    const user = await db.findOne(COLLECTIONS.USERS, { email });
    if (!user) throw unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) throw unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');

    const token = signAccessToken({ sub: user._id, role: user.role, email: user.email });
    res.json({ success: true, data: { token, user: sanitizeUser(user) } });
  }),
);

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const user = await db.findById(COLLECTIONS.USERS, req.user.id);
    if (!user) throw unauthorized('Account not found.');
    const stores = await db.find(COLLECTIONS.STORES, { userId: req.user.id });
    res.json({
      success: true,
      data: {
        user: sanitizeUser(user),
        storeConnected: stores.some((s) => s.connectionStatus === 'connected'),
        stores: stores.map((s) => ({
          id: s._id,
          storeName: s.storeName,
          sellerId: s.sellerId,
          platform: s.platform,
          connectionStatus: s.connectionStatus,
          mode: s.mode,
          lastSyncedAt: s.lastSyncedAt,
        })),
      },
    });
  }),
);

authRouter.post('/logout', requireAuth, (_req, res) => {
  res.json({ success: true, data: { message: 'Logged out successfully.' } });
});
