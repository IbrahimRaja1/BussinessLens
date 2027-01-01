import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './core/env.js';
import { errorHandler, notFoundHandler } from './core/errors.js';
import { authRouter } from './features/auth/auth.routes.js';
import { storesRouter } from './features/stores/stores.routes.js';
import { analyticsRouter } from './features/analytics/analytics.routes.js';
import { competitorsRouter } from './features/competitors/competitors.routes.js';
import { adminRouter } from './features/admin/admin.routes.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use((req, res, next) => {
    req.requestId = req.headers['x-request-id'] || crypto.randomUUID();
    res.setHeader('x-request-id', req.requestId);
    next();
  });

  app.use(helmet());

  const allowedOrigins = env.CLIENT_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);
  const extPrefixes = env.EXTENSION_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean);

  app.use(
    cors({
      origin(origin, cb) {
        if (!origin) return cb(null, true);
        if (allowedOrigins.includes(origin)) return cb(null, true);
        if (extPrefixes.some((p) => origin.startsWith(p))) return cb(null, true);
        if (env.NODE_ENV !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
          return cb(null, true);
        }
        return cb(null, false);
      },
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '1mb' }));

  const apiLimiter = rateLimit({
    windowMs: 15 * 60_000,
    max: env.NODE_ENV === 'test' ? 1000 : 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: { code: 'RATE_LIMITED', message: 'Too many requests. Please try again shortly.' },
    },
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60_000,
    max: env.NODE_ENV === 'test' ? 500 : 40,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.use('/api', apiLimiter);
  app.use('/api/v1/health', (_req, res) =>
    res.json({ success: true, data: { status: 'ok', timestamp: new Date().toISOString() } }),
  );
  app.use('/api/v1/auth', authLimiter, authRouter);
  app.use('/api/v1/stores', storesRouter);
  app.use('/api/v1/analytics', analyticsRouter);
  app.use('/api/v1/competitors', competitorsRouter);
  app.use('/api/v1/admin', adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
