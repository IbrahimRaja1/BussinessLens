import crypto from 'node:crypto';
import { z } from 'zod';
import { Router } from 'express';
import { USER_ROLES } from '@businesslens/shared';
import { env } from '../../core/env.js';
import { getDb, COLLECTIONS } from '../../db/index.js';
import { hashPassword, verifyPassword } from '../../core/crypto.js';
import { signAccessToken } from '../../core/jwt.js';
import { badRequest, conflict, unauthorized } from '../../core/errors.js';
import { asyncHandler } from '../../core/middleware/asyncHandler.js';
import { validate } from '../../core/middleware/validate.js';
import { requireAuth } from '../../core/middleware/auth.js';
import { logger } from '../../core/logger.js';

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

const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please provide a valid email address.'),
});

const resetPasswordSchema = z.object({
  token: z.string().trim().min(20, 'Invalid reset token.'),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
});

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

async function sendResetEmail({ to, name, resetUrl }) {
  if (!env.RESEND_API_KEY) return false;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [to],
      subject: 'Reset your BusinessLens password',
      html: `
        <div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#0f172a">
          <h2 style="margin:0 0 12px">Reset your BusinessLens password</h2>
          <p style="font-size:14px;color:#475569">Hi ${String(name || 'there').replace(/[<>]/g, '')},</p>
          <p style="font-size:14px;color:#475569">We received a request to reset your password. This link expires in <strong>30 minutes</strong>.</p>
          <p style="margin:24px 0">
            <a href="${resetUrl}" style="background:#f85606;color:#fff;padding:10px 20px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">Reset Password</a>
          </p>
          <p style="font-size:12px;color:#64748b">If you didn't request this, you can safely ignore this email.</p>
        </div>
      `,
    }),
    signal: AbortSignal.timeout(8000),
  });
  return res.ok;
}

authRouter.post(
  '/forgot-password',
  validate(forgotPasswordSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { email } = req.body;
    const genericMsg = 'If an account exists for that email, a password reset link has been sent.';
    const user = await db.findOne(COLLECTIONS.USERS, { email });

    if (!user) {
      return res.json({ success: true, data: { message: genericMsg } });
    }

    // Invalidate previous unused reset tokens for this user
    await db.deleteMany(COLLECTIONS.PASSWORD_RESETS, { userId: user._id });

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = sha256(rawToken);
    const expiresAt = new Date(Date.now() + 30 * 60_000).toISOString();

    await db.insertOne(COLLECTIONS.PASSWORD_RESETS, {
      userId: user._id,
      tokenHash,
      expiresAt,
      used: false,
    });

    const primaryOrigin = env.CLIENT_ORIGIN.split(',')[0].trim().replace(/\/$/, '');
    const resetUrl = `${primaryOrigin}/reset-password?token=${rawToken}`;

    let emailSent = false;
    if (env.RESEND_API_KEY) {
      emailSent = await sendResetEmail({ to: user.email, name: user.name, resetUrl }).catch(
        (err) => {
          logger.error('Failed to send password reset email:', { message: err.message });
          return false;
        },
      );
    } else {
      logger.warn('RESEND_API_KEY not configured — password reset email was not sent.', {
        email: user.email,
      });
    }

    res.json({
      success: true,
      data: {
        message: emailSent
          ? genericMsg
          : env.NODE_ENV === 'production'
            ? 'Email service is not configured on this server yet. Please set RESEND_API_KEY in Vercel to enable emailed reset links.'
            : 'Reset link generated (local dev mode).',
        ...(env.NODE_ENV !== 'production' && !emailSent ? { devResetUrl: resetUrl } : {}),
      },
    });
  }),
);

authRouter.post(
  '/reset-password',
  validate(resetPasswordSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { token, password } = req.body;
    const tokenHash = sha256(token);

    const record = await db.findOne(COLLECTIONS.PASSWORD_RESETS, { tokenHash, used: false });
    if (!record || Date.parse(record.expiresAt) < Date.now()) {
      throw badRequest(
        'This password reset link is invalid or has expired. Please request a new one.',
        null,
        'RESET_TOKEN_INVALID',
      );
    }

    const user = await db.findById(COLLECTIONS.USERS, record.userId);
    if (!user) {
      throw badRequest('Account not found.', null, 'USER_NOT_FOUND');
    }

    const passwordHash = await hashPassword(password);
    await db.updateById(COLLECTIONS.USERS, user._id, { passwordHash });
    await db.updateById(COLLECTIONS.PASSWORD_RESETS, record._id, { used: true });

    res.json({
      success: true,
      data: { message: 'Password has been reset successfully. You can now sign in.' },
    });
  }),
);
