import { Router } from 'express';
import { getDb, COLLECTIONS } from '../../db/index.js';
import { env } from '../../core/env.js';
import { asyncHandler } from '../../core/middleware/asyncHandler.js';
import { requireAuth } from '../../core/middleware/auth.js';

export const adminRouter = Router();

adminRouter.get(
  '/health',
  asyncHandler(async (_req, res) => {
    const db = getDb();
    res.json({
      success: true,
      data: {
        status: 'ok',
        service: 'businesslens-api',
        version: '1.0.0',
        databaseMode: db.mode,
        liveDarazOAuth: env.HAS_LIVE_DARAZ_CREDENTIALS,
        timestamp: new Date().toISOString(),
      },
    });
  }),
);

adminRouter.get(
  '/system-status',
  requireAuth,
  asyncHandler(async (_req, res) => {
    const db = getDb();
    const counts = await Promise.all([
      db.count(COLLECTIONS.USERS),
      db.count(COLLECTIONS.STORES),
      db.count(COLLECTIONS.STORE_PRODUCTS),
      db.count(COLLECTIONS.STORE_ORDERS),
      db.count(COLLECTIONS.PRODUCTS),
      db.count(COLLECTIONS.SELLERS),
      db.count(COLLECTIONS.PRODUCT_OBSERVATIONS),
      db.count(COLLECTIONS.SALES_ESTIMATES),
      db.count(COLLECTIONS.SYNC_LOGS),
    ]);

    res.json({
      success: true,
      data: {
        databaseMode: db.mode,
        liveDarazOAuth: env.HAS_LIVE_DARAZ_CREDENTIALS,
        nodeVersion: process.version,
        uptimeSeconds: Math.round(process.uptime()),
        collections: {
          users: counts[0],
          stores: counts[1],
          storeProducts: counts[2],
          storeOrders: counts[3],
          competitorProducts: counts[4],
          competitorSellers: counts[5],
          productObservations: counts[6],
          salesEstimates: counts[7],
          syncLogs: counts[8],
        },
      },
    });
  }),
);
