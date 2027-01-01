import { Router } from 'express';
import { z } from 'zod';
import {
  CONNECTION_STATUS,
  DATA_SOURCES,
  PLATFORM,
  STORE_MODE,
  SYNC_STATUS,
} from '@businesslens/shared';
import { env } from '../../core/env.js';
import { encryptSecret, decryptSecret, generateRandomState } from '../../core/crypto.js';
import { badRequest, notFound } from '../../core/errors.js';
import { asyncHandler } from '../../core/middleware/asyncHandler.js';
import { requireAuth } from '../../core/middleware/auth.js';
import { validate } from '../../core/middleware/validate.js';
import { getDb, COLLECTIONS } from '../../db/index.js';
import {
  buildDarazAuthorizeUrl,
  exchangeDarazAuthCode,
  fetchAllDarazOrders,
  fetchAllDarazProducts,
  fetchDarazOrdersItems,
  fetchDarazSellerInfo,
  refreshDarazAccessToken,
} from '../../integrations/daraz/daraz.auth.js';
import { mapDarazOrders, mapDarazProducts } from '../../integrations/daraz/daraz.mapper.js';
import {
  buildSandboxStoreCatalog,
  createSandboxTokens,
} from '../../integrations/daraz/daraz.sandbox.js';

const connectSandboxSchema = z.object({
  storeName: z.string().trim().min(2).max(80).optional().default('My Daraz Store (Sandbox)'),
  sellerId: z.string().trim().min(2).max(40).optional(),
});

function sanitizeStore(store) {
  return {
    id: store._id,
    platform: store.platform,
    storeName: store.storeName,
    sellerId: store.sellerId,
    connectionStatus: store.connectionStatus,
    mode: store.mode,
    lastSyncedAt: store.lastSyncedAt,
    createdAt: store.createdAt,
    updatedAt: store.updatedAt,
  };
}

async function logSync({ userId, source, status, message, metadata = null }) {
  const db = getDb();
  await db.insertOne(COLLECTIONS.SYNC_LOGS, {
    userId,
    source,
    status,
    message,
    metadata,
    timestamp: new Date().toISOString(),
  });
}

async function saveEncryptedTokens({ storeId, tokenPayload }) {
  const db = getDb();
  const now = Date.now();
  const accessExpiry = tokenPayload.expires_in
    ? new Date(now + Number(tokenPayload.expires_in) * 1000).toISOString()
    : null;
  const refreshExpiry = tokenPayload.refresh_expires_in
    ? new Date(now + Number(tokenPayload.refresh_expires_in) * 1000).toISOString()
    : null;

  await db.upsertOne(
    COLLECTIONS.PLATFORM_TOKENS,
    { storeId },
    {
      encryptedAccessToken: encryptSecret(tokenPayload.access_token),
      encryptedRefreshToken: encryptSecret(tokenPayload.refresh_token),
      accessTokenExpiry: accessExpiry,
      refreshTokenExpiry: refreshExpiry,
    },
  );
}

async function ensureFreshAccessToken(store) {
  const db = getDb();
  const tokenDoc = await db.findOne(COLLECTIONS.PLATFORM_TOKENS, { storeId: store._id });
  if (!tokenDoc || !tokenDoc.encryptedAccessToken) {
    throw badRequest('Store OAuth tokens are missing. Please reconnect your Daraz store.');
  }

  const expiryMs = tokenDoc.accessTokenExpiry ? Date.parse(tokenDoc.accessTokenExpiry) : Infinity;
  const needsRefresh = expiryMs - Date.now() < 5 * 60_000;

  if (needsRefresh && tokenDoc.encryptedRefreshToken && store.mode === STORE_MODE.LIVE_OAUTH) {
    const refreshToken = decryptSecret(tokenDoc.encryptedRefreshToken);
    const refreshed = await refreshDarazAccessToken(refreshToken);
    await saveEncryptedTokens({ storeId: store._id, tokenPayload: refreshed });
    return refreshed.access_token;
  }

  return decryptSecret(tokenDoc.encryptedAccessToken);
}

export async function syncStoreData(store) {
  const db = getDb();
  const nowIso = new Date().toISOString();

  if (store.mode === STORE_MODE.SANDBOX_DEMO) {
    const { products, orders } = buildSandboxStoreCatalog({
      storeId: store._id,
      userId: store.userId,
    });

    for (const prod of products) {
      await db.upsertOne(COLLECTIONS.STORE_PRODUCTS, { storeId: store._id, sku: prod.sku }, prod);
    }
    for (const ord of orders) {
      await db.upsertOne(
        COLLECTIONS.STORE_ORDERS,
        { storeId: store._id, darazOrderId: ord.darazOrderId },
        ord,
      );
    }

    const updated = await db.updateById(COLLECTIONS.STORES, store._id, {
      connectionStatus: CONNECTION_STATUS.CONNECTED,
      lastSyncedAt: nowIso,
    });
    await logSync({
      userId: store.userId,
      source: DATA_SOURCES.DARAZ_SANDBOX,
      status: SYNC_STATUS.SUCCESS,
      message: `Synced ${products.length} products and ${orders.length} orders from Daraz Sandbox.`,
      metadata: { storeId: store._id, products: products.length, orders: orders.length },
    });
    return { store: updated, productsSynced: products.length, ordersSynced: orders.length };
  }

  const accessToken = await ensureFreshAccessToken(store);
  const [productsPayload, ordersPayload] = await Promise.all([
    fetchAllDarazProducts(accessToken),
    fetchAllDarazOrders(accessToken, { days: 180, maxOrders: 500 }),
  ]);

  const products = mapDarazProducts(productsPayload, {
    storeId: store._id,
    userId: store.userId,
    source: DATA_SOURCES.DARAZ_OPEN_API,
  });
  const orders = mapDarazOrders(ordersPayload, {
    storeId: store._id,
    userId: store.userId,
    source: DATA_SOURCES.DARAZ_OPEN_API,
  });

  const statusSummary = {};
  const orderStatusById = new Map();
  for (const ord of orders) {
    statusSummary[ord.status] = (statusSummary[ord.status] || 0) + 1;
    orderStatusById.set(ord.darazOrderId, ord.status);
  }
  const summaryText = Object.entries(statusSummary)
    .map(([k, v]) => `${k}: ${v}`)
    .join(', ');

  // Fetch order line items so we can compute REAL unitsSold & revenue per SKU
  // and populate primaryProductTitle / primarySku on orders!
  const keyStats = new Map();
  const productIdStats = new Map();
  const orderMetaMap = new Map();
  let itemsLoaded = false;
  let totalOrderItemsRead = 0;

  const addStat = (map, rawKey, price) => {
    const key = String(rawKey || '').trim().toLowerCase();
    if (!key) return;
    const cur = map.get(key) || { units: 0, revenue: 0 };
    cur.units += 1;
    cur.revenue += price;
    map.set(key, cur);
  };

  if (orders.length > 0) {
    try {
      const orderItemsBundles = await fetchDarazOrdersItems(
        accessToken,
        orders.map((o) => o.darazOrderId),
      );
      itemsLoaded = orderItemsBundles.length > 0;
      for (const bundle of orderItemsBundles) {
        const oid = String(bundle.order_id || '');
        const items = Array.isArray(bundle.order_items) ? bundle.order_items : [];
        totalOrderItemsRead += items.length;
        if (items.length > 0) {
          const first = items[0];
          orderMetaMap.set(oid, {
            primarySku: first.sku || first.seller_sku || first.shop_sku || null,
            primaryProductTitle: first.name || null,
          });
        }

        const orderStatus = orderStatusById.get(oid) || '';
        for (const item of items) {
          const itemStatus = String(item.status || orderStatus).toLowerCase();
          if (itemStatus.includes('cancel') || itemStatus.includes('return') || itemStatus === 'failed') {
            continue;
          }
          const price = Number(item.paid_price ?? item.item_price ?? 0);
          const validPrice = Number.isFinite(price) ? price : 0;

          // Index by every possible Daraz SKU identifier so multi-variant items always match
          const seenKeys = new Set();
          for (const candidate of [item.sku, item.seller_sku, item.shop_sku, item.sku_id]) {
            const k = String(candidate || '').trim().toLowerCase();
            if (k && !seenKeys.has(k)) {
              seenKeys.add(k);
              addStat(keyStats, k, validPrice);
            }
          }
          const pidKey = String(item.product_id || '').trim();
          if (pidKey) addStat(productIdStats, pidKey, validPrice);
        }
      }
    } catch {
      itemsLoaded = false;
    }
  }

  // Preserve manually entered costPrice across re-syncs
  const existingProducts = await db.find(COLLECTIONS.STORE_PRODUCTS, { storeId: store._id });
  const existingCostBySku = new Map();
  for (const ep of existingProducts) {
    if (ep.costPrice !== null && ep.costPrice !== undefined) {
      existingCostBySku.set(ep.sku, ep.costPrice);
    }
  }

  const variantCountByItemId = new Map();
  for (const p of products) {
    const pid = String(p.darazItemId || '').trim();
    variantCountByItemId.set(pid, (variantCountByItemId.get(pid) || 0) + 1);
  }

  for (const prod of products) {
    if (existingCostBySku.has(prod.sku)) {
      prod.costPrice = existingCostBySku.get(prod.sku);
    }
    if (itemsLoaded) {
      const candidates = [prod.sku, prod.shopSku, prod.skuId]
        .map((v) => String(v || '').trim().toLowerCase())
        .filter(Boolean);
      let matched = null;
      for (const k of candidates) {
        if (keyStats.has(k)) {
          matched = keyStats.get(k);
          break;
        }
      }
      if (!matched) {
        const pidKey = String(prod.darazItemId || '').trim();
        const isSingleVariant = (variantCountByItemId.get(pidKey) || 1) === 1;
        if (isSingleVariant && productIdStats.has(pidKey)) {
          matched = productIdStats.get(pidKey);
        }
      }
      const stats = matched || { units: 0, revenue: 0 };
      prod.unitsSold = stats.units;
      prod.revenue = Math.round(stats.revenue * 100) / 100;
    }
    await db.upsertOne(COLLECTIONS.STORE_PRODUCTS, { storeId: store._id, sku: prod.sku }, prod);
  }
  // Prefer English product titles mapped from store catalog when populating order items
  const englishTitleBySku = new Map();
  for (const p of products) {
    for (const k of [p.sku, p.shopSku, p.skuId]) {
      if (k) englishTitleBySku.set(String(k).trim().toLowerCase(), p.title);
    }
  }

  for (const ord of orders) {
    const meta = orderMetaMap.get(ord.darazOrderId);
    if (meta) {
      ord.primarySku = meta.primarySku || ord.primarySku;
      const mappedTitle = meta.primarySku
        ? englishTitleBySku.get(String(meta.primarySku).trim().toLowerCase())
        : null;
      ord.primaryProductTitle = mappedTitle || meta.primaryProductTitle || ord.primaryProductTitle;
    }
    await db.upsertOne(
      COLLECTIONS.STORE_ORDERS,
      { storeId: store._id, darazOrderId: ord.darazOrderId },
      ord,
    );
  }

  const updated = await db.updateById(COLLECTIONS.STORES, store._id, {
    connectionStatus: CONNECTION_STATUS.CONNECTED,
    lastSyncedAt: nowIso,
  });
  await logSync({
    userId: store.userId,
    source: DATA_SOURCES.DARAZ_OPEN_API,
    status: SYNC_STATUS.SUCCESS,
    message: `Synced ${products.length} SKU variants, ${orders.length} orders, and ${totalOrderItemsRead} order items (last 180d${summaryText ? ` — ${summaryText}` : ''}).`,
    metadata: { storeId: store._id, products: products.length, orders: orders.length },
  });
  return { store: updated, productsSynced: products.length, ordersSynced: orders.length };
}

export const storesRouter = Router();

storesRouter.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const stores = await db.find(COLLECTIONS.STORES, { userId: req.user.id });
    res.json({
      success: true,
      data: {
        stores: stores.map(sanitizeStore),
        liveOAuthConfigured: env.HAS_LIVE_DARAZ_CREDENTIALS,
      },
    });
  }),
);

storesRouter.get(
  '/daraz/authorize',
  requireAuth,
  asyncHandler(async (req, res) => {
    if (!env.HAS_LIVE_DARAZ_CREDENTIALS) {
      return res.json({
        success: true,
        data: {
          mode: STORE_MODE.SANDBOX_DEMO,
          authorizeUrl: null,
          message:
            'Live DARAZ_APP_KEY / DARAZ_APP_SECRET are not set in .env. Use the Sandbox Demo connection button to test the complete analytics workflow locally.',
        },
      });
    }

    const db = getDb();
    const state = generateRandomState();
    await db.insertOne(COLLECTIONS.OAUTH_STATES, {
      state,
      userId: req.user.id,
      expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
    });

    res.json({
      success: true,
      data: {
        mode: STORE_MODE.LIVE_OAUTH,
        authorizeUrl: buildDarazAuthorizeUrl({ state }),
      },
    });
  }),
);

storesRouter.get(
  '/daraz/callback',
  asyncHandler(async (req, res) => {
    const { code, state } = req.query;
    if (!code || !state) {
      return res.redirect(`${env.CLIENT_ORIGIN}/settings?daraz=error&reason=missing_params`);
    }

    const db = getDb();
    const savedState = await db.findOne(COLLECTIONS.OAUTH_STATES, { state: String(state) });
    if (!savedState || Date.parse(savedState.expiresAt) < Date.now()) {
      return res.redirect(`${env.CLIENT_ORIGIN}/settings?daraz=error&reason=invalid_state`);
    }
    await db.deleteById(COLLECTIONS.OAUTH_STATES, savedState._id);

    try {
      const tokenPayload = await exchangeDarazAuthCode(String(code));
      const sellerRes = await fetchDarazSellerInfo(tokenPayload.access_token).catch(() => null);
      const sellerData = sellerRes?.data || {};
      const sellerId = String(sellerData.seller_id || tokenPayload.account_id || `PK-${Date.now()}`);
      const storeName = sellerData.name || tokenPayload.account || 'Connected Daraz Store';

      const { doc: store } = await db.upsertOne(
        COLLECTIONS.STORES,
        { userId: savedState.userId, platform: PLATFORM.DARAZ, sellerId },
        {
          storeName,
          connectionStatus: CONNECTION_STATUS.CONNECTED,
          mode: STORE_MODE.LIVE_OAUTH,
          lastSyncedAt: null,
        },
      );

      await saveEncryptedTokens({ storeId: store._id, tokenPayload });
      await syncStoreData(store).catch(async (syncErr) => {
        await logSync({
          userId: savedState.userId,
          source: DATA_SOURCES.DARAZ_OPEN_API,
          status: SYNC_STATUS.PARTIAL,
          message: `Store connected, initial sync failed: ${syncErr.message}`,
        });
      });

      return res.redirect(`${env.CLIENT_ORIGIN}/settings?daraz=connected`);
    } catch (err) {
      await logSync({
        userId: savedState.userId,
        source: DATA_SOURCES.DARAZ_OPEN_API,
        status: SYNC_STATUS.FAILED,
        message: `OAuth callback failed: ${err.message}`,
      });
      return res.redirect(`${env.CLIENT_ORIGIN}/settings?daraz=error&reason=token_exchange`);
    }
  }),
);

storesRouter.post(
  '/daraz/connect-sandbox',
  requireAuth,
  validate(connectSandboxSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const sellerId = req.body.sellerId || `PK-SBX-${req.user.id.slice(-6).toUpperCase()}`;
    const tokenPayload = createSandboxTokens(sellerId.toLowerCase());

    const { doc: store } = await db.upsertOne(
      COLLECTIONS.STORES,
      { userId: req.user.id, platform: PLATFORM.DARAZ },
      {
        storeName: req.body.storeName,
        sellerId,
        connectionStatus: CONNECTION_STATUS.CONNECTED,
        mode: STORE_MODE.SANDBOX_DEMO,
      },
    );

    await saveEncryptedTokens({ storeId: store._id, tokenPayload });
    const syncResult = await syncStoreData(store);

    res.status(201).json({
      success: true,
      data: {
        store: sanitizeStore(syncResult.store),
        productsSynced: syncResult.productsSynced,
        ordersSynced: syncResult.ordersSynced,
        notice:
          'Connected in Sandbox Demo mode. Supply DARAZ_APP_KEY and DARAZ_APP_SECRET to switch to live Daraz OAuth.',
      },
    });
  }),
);

storesRouter.post(
  '/:storeId/sync',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const store = await db.findById(COLLECTIONS.STORES, req.params.storeId);
    if (!store || store.userId !== req.user.id) throw notFound('Store not found.');
    const result = await syncStoreData(store);
    res.json({
      success: true,
      data: {
        store: sanitizeStore(result.store),
        productsSynced: result.productsSynced,
        ordersSynced: result.ordersSynced,
      },
    });
  }),
);

storesRouter.delete(
  '/:storeId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const store = await db.findById(COLLECTIONS.STORES, req.params.storeId);
    if (!store || store.userId !== req.user.id) throw notFound('Store not found.');
    await db.deleteMany(COLLECTIONS.PLATFORM_TOKENS, { storeId: store._id });
    await db.updateById(COLLECTIONS.STORES, store._id, {
      connectionStatus: CONNECTION_STATUS.DISCONNECTED,
    });
    await logSync({
      userId: req.user.id,
      source: store.mode === STORE_MODE.LIVE_OAUTH ? DATA_SOURCES.DARAZ_OPEN_API : DATA_SOURCES.DARAZ_SANDBOX,
      status: SYNC_STATUS.SUCCESS,
      message: `Disconnected store "${store.storeName}" and revoked stored OAuth tokens.`,
    });
    res.json({ success: true, data: { disconnected: true } });
  }),
);

storesRouter.get(
  '/sync-logs',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const logs = await db.find(
      COLLECTIONS.SYNC_LOGS,
      { userId: req.user.id },
      { sort: { timestamp: -1 }, limit: 40 },
    );
    res.json({ success: true, data: { logs } });
  }),
);
