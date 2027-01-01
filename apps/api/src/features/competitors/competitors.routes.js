import { Router } from 'express';
import { z } from 'zod';
import {
  DATA_DISCLAIMER,
  DATA_SOURCES,
  SYNC_STATUS,
  extractDarazProductId,
  extractDarazSellerSlug,
  extractDarazVariantId,
  isDarazUrl,
  normalizeCanonicalUrl,
  parseDisplayedSoldCount,
  parsePkrPrice,
} from '@businesslens/shared';
import { getDb, COLLECTIONS } from '../../db/index.js';
import { badRequest, notFound } from '../../core/errors.js';
import { asyncHandler } from '../../core/middleware/asyncHandler.js';
import { requireAuth } from '../../core/middleware/auth.js';
import { validate } from '../../core/middleware/validate.js';
import { calculateAllEstimates } from '../estimation/estimation.engine.js';

const optionalUrl = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((v) => {
    if (!v || typeof v !== 'string') return null;
    const trimmed = v.trim();
    if (!/^https?:\/\//i.test(trimmed)) return null;
    try {
      new URL(trimmed);
      return trimmed;
    } catch {
      return null;
    }
  });

const optionalTrimmed = (max) =>
  z
    .union([z.string(), z.number(), z.null(), z.undefined()])
    .transform((v) => {
      if (v === null || v === undefined) return null;
      const s = String(v).trim();
      return s ? s.slice(0, max) : null;
    });

const productObservationSchema = z.object({
  darazProductId: optionalTrimmed(60).transform((v) => v || undefined),
  productUrl: z.string().trim().url('A valid product URL is required.'),
  title: z.string().trim().min(1, 'Product title is required.').transform((s) => s.slice(0, 400)),
  variantIdentifier: optionalTrimmed(80),
  category: optionalTrimmed(120),
  sellerName: optionalTrimmed(160),
  darazSellerId: optionalTrimmed(120),
  sellerUrl: optionalUrl,
  observedPrice: z.union([z.number(), z.string(), z.null(), z.undefined()]).optional(),
  displayedSoldCount: z.union([z.number(), z.string(), z.null(), z.undefined()]).optional(),
  rating: z
    .union([z.number(), z.string(), z.null(), z.undefined()])
    .transform((v) => {
      if (v === null || v === undefined || v === '') return null;
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 && n <= 5 ? Math.round(n * 10) / 10 : null;
    }),
  reviewCount: z
    .union([z.number(), z.string(), z.null(), z.undefined()])
    .transform((v) => {
      if (v === null || v === undefined || v === '') return null;
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
    }),
  availability: optionalTrimmed(100),
  source: z
    .enum([
      DATA_SOURCES.CHROME_EXTENSION,
      DATA_SOURCES.MANUAL_OBSERVATION,
      DATA_SOURCES.SEED_PUBLIC_SAMPLE,
    ])
    .optional()
    .default(DATA_SOURCES.CHROME_EXTENSION),
  observedAt: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((v) => {
      if (!v) return undefined;
      const ms = Date.parse(v);
      return Number.isFinite(ms) ? new Date(ms).toISOString() : undefined;
    }),
});

const sellerObservationSchema = z.object({
  darazSellerId: optionalTrimmed(120).transform((v) => v || undefined),
  sellerName: z.string().trim().min(1).transform((s) => s.slice(0, 160)),
  sellerUrl: z.string().trim().url('A valid seller store URL is required.'),
  observedProductCount: z
    .union([z.number(), z.string(), z.null(), z.undefined()])
    .transform((v) => {
      if (v === null || v === undefined || v === '') return null;
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
    }),
  rating: z
    .union([z.number(), z.string(), z.null(), z.undefined()])
    .transform((v) => {
      if (v === null || v === undefined || v === '') return null;
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 && n <= 5 ? Math.round(n * 10) / 10 : null;
    }),
  products: z.array(productObservationSchema).max(50).optional().default([]),
  source: z
    .enum([DATA_SOURCES.CHROME_EXTENSION, DATA_SOURCES.MANUAL_OBSERVATION])
    .optional()
    .default(DATA_SOURCES.CHROME_EXTENSION),
  observedAt: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((v) => {
      if (!v) return undefined;
      const ms = Date.parse(v);
      return Number.isFinite(ms) ? new Date(ms).toISOString() : undefined;
    }),
});

function toNullableFloat(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

function toNullableInt(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

function hourBucket(iso) {
  return String(iso).slice(0, 13);
}

export async function persistEstimatesForProduct(productId, darazProductId, now = new Date()) {
  const db = getDb();
  const observations = await db.find(
    COLLECTIONS.PRODUCT_OBSERVATIONS,
    { productId },
    { sort: { observedAt: 1 } },
  );
  const estimates = calculateAllEstimates(observations, now);

  for (const period of ['7d', '30d']) {
    const est = estimates[period];
    await db.upsertOne(
      COLLECTIONS.SALES_ESTIMATES,
      { productId, period },
      { productId, darazProductId, ...est },
    );
  }
  return estimates;
}

export async function recordProductObservation(payload, userId) {
  const db = getDb();

  if (!isDarazUrl(payload.productUrl)) {
    throw badRequest('Only public Daraz Pakistan (daraz.pk) product URLs are supported.');
  }

  const darazProductId = payload.darazProductId || extractDarazProductId(payload.productUrl);
  if (!darazProductId) {
    throw badRequest('Could not identify a Daraz Product ID from the provided URL.');
  }

  const canonicalUrl = normalizeCanonicalUrl(payload.productUrl);
  const variantIdentifier = payload.variantIdentifier || extractDarazVariantId(payload.productUrl) || null;
  const observedAt = payload.observedAt || new Date().toISOString();

  let sellerDoc = null;
  const inferredSellerId =
    payload.darazSellerId ||
    (payload.sellerUrl ? extractDarazSellerSlug(payload.sellerUrl) : null) ||
    (payload.sellerName
      ? payload.sellerName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
      : null);

  if (inferredSellerId) {
    const { doc } = await db.upsertOne(
      COLLECTIONS.SELLERS,
      { darazSellerId: inferredSellerId },
      {
        sellerName: payload.sellerName || inferredSellerId,
        ...(payload.sellerUrl ? { sellerUrl: normalizeCanonicalUrl(payload.sellerUrl) } : {}),
      },
    );
    sellerDoc = doc;
  }

  const { doc: productDoc } = await db.upsertOne(
    COLLECTIONS.PRODUCTS,
    { darazProductId },
    {
      title: payload.title,
      productUrl: canonicalUrl,
      sellerId: sellerDoc ? sellerDoc._id : null,
      darazSellerId: sellerDoc ? sellerDoc.darazSellerId : null,
      sellerName: payload.sellerName || sellerDoc?.sellerName || null,
      variantIdentifier,
      ...(payload.category ? { category: payload.category } : {}),
    },
  );

  const observedPrice = parsePkrPrice(payload.observedPrice);
  const parsedSold = parseDisplayedSoldCount(payload.displayedSoldCount);
  const rating = toNullableFloat(payload.rating);
  const reviewCount = toNullableInt(payload.reviewCount);

  const dedupeKey = `${darazProductId}:${hourBucket(observedAt)}:${observedPrice ?? 'na'}:${parsedSold.value ?? 'na'}`;
  const existing = await db.findOne(COLLECTIONS.PRODUCT_OBSERVATIONS, { dedupeKey });

  let observation = existing;
  const deduplicated = Boolean(existing);

  if (!existing) {
    observation = await db.insertOne(COLLECTIONS.PRODUCT_OBSERVATIONS, {
      productId: productDoc._id,
      darazProductId,
      observedPrice,
      displayedSoldCount: parsedSold.value,
      displayedSoldRaw: parsedSold.rawText,
      isSoldCountRounded: parsedSold.isRounded,
      rating: rating !== null && rating >= 0 && rating <= 5 ? rating : null,
      reviewCount,
      availability: payload.availability || null,
      source: payload.source || DATA_SOURCES.CHROME_EXTENSION,
      observedByUserId: userId,
      observedAt,
      dedupeKey,
    });
  }

  const estimates = await persistEstimatesForProduct(productDoc._id, darazProductId);
  return { product: productDoc, seller: sellerDoc, observation, deduplicated, estimates };
}

export const competitorsRouter = Router();

competitorsRouter.post(
  '/observations/product',
  requireAuth,
  validate(productObservationSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    try {
      const result = await recordProductObservation(req.body, req.user.id);
      await db.insertOne(COLLECTIONS.SYNC_LOGS, {
        userId: req.user.id,
        source: req.body.source || DATA_SOURCES.CHROME_EXTENSION,
        status: result.deduplicated ? SYNC_STATUS.SKIPPED : SYNC_STATUS.SUCCESS,
        message: result.deduplicated
          ? `Duplicate observation ignored for Daraz item ${result.product.darazProductId}.`
          : `Saved observation for "${result.product.title}".`,
        metadata: { darazProductId: result.product.darazProductId, deduplicated: result.deduplicated },
        timestamp: new Date().toISOString(),
      });

      res.status(result.deduplicated ? 200 : 201).json({
        success: true,
        data: {
          dataType: 'estimated_competitor_intelligence',
          disclaimer: DATA_DISCLAIMER.COMPETITOR_ESTIMATE,
          ...result,
        },
      });
    } catch (err) {
      await db.insertOne(COLLECTIONS.SYNC_LOGS, {
        userId: req.user.id,
        source: req.body.source || DATA_SOURCES.CHROME_EXTENSION,
        status: SYNC_STATUS.FAILED,
        message: `Observation sync failed: ${err.message}`,
        timestamp: new Date().toISOString(),
      });
      throw err;
    }
  }),
);

competitorsRouter.post(
  '/observations/seller',
  requireAuth,
  validate(sellerObservationSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    if (!isDarazUrl(req.body.sellerUrl)) {
      throw badRequest('Only public Daraz Pakistan (daraz.pk) seller URLs are supported.');
    }

    const darazSellerId = req.body.darazSellerId || extractDarazSellerSlug(req.body.sellerUrl);
    if (!darazSellerId) throw badRequest('Could not extract a Daraz seller identifier from URL.');

    const observedAt = req.body.observedAt || new Date().toISOString();
    const { doc: seller } = await db.upsertOne(
      COLLECTIONS.SELLERS,
      { darazSellerId },
      {
        sellerName: req.body.sellerName,
        sellerUrl: normalizeCanonicalUrl(req.body.sellerUrl),
      },
    );

    const dedupeKey = `seller:${darazSellerId}:${hourBucket(observedAt)}:${req.body.observedProductCount ?? 'na'}`;
    const existing = await db.findOne(COLLECTIONS.SELLER_OBSERVATIONS, { dedupeKey });
    let sellerObservation = existing;
    if (!existing) {
      sellerObservation = await db.insertOne(COLLECTIONS.SELLER_OBSERVATIONS, {
        sellerId: seller._id,
        darazSellerId,
        observedProductCount: req.body.observedProductCount ?? null,
        rating: req.body.rating ?? null,
        source: req.body.source,
        observedByUserId: req.user.id,
        observedAt,
        dedupeKey,
      });
    }

    const ingestedProducts = [];
    for (const item of req.body.products || []) {
      if (!isDarazUrl(item.productUrl)) continue;
      const saved = await recordProductObservation(
        {
          ...item,
          sellerName: item.sellerName || seller.sellerName,
          darazSellerId: item.darazSellerId || seller.darazSellerId,
          sellerUrl: item.sellerUrl || seller.sellerUrl,
          source: req.body.source,
          observedAt,
        },
        req.user.id,
      );
      ingestedProducts.push({
        darazProductId: saved.product.darazProductId,
        title: saved.product.title,
        deduplicated: saved.deduplicated,
      });
    }

    await db.insertOne(COLLECTIONS.SYNC_LOGS, {
      userId: req.user.id,
      source: req.body.source,
      status: SYNC_STATUS.SUCCESS,
      message: `Saved seller observation for "${seller.sellerName}" (${ingestedProducts.length} listed products).`,
      timestamp: new Date().toISOString(),
    });

    res.status(201).json({
      success: true,
      data: {
        dataType: 'estimated_competitor_intelligence',
        disclaimer: DATA_DISCLAIMER.COMPETITOR_ESTIMATE,
        seller,
        observation: sellerObservation,
        productsProcessed: ingestedProducts,
      },
    });
  }),
);

competitorsRouter.get(
  '/products',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { search, confidence } = req.query;

    const [products, allObs, allEstimates] = await Promise.all([
      db.find(COLLECTIONS.PRODUCTS, {}, { sort: { updatedAt: -1 } }),
      db.find(COLLECTIONS.PRODUCT_OBSERVATIONS, {}, { sort: { observedAt: -1 } }),
      db.find(COLLECTIONS.SALES_ESTIMATES, {}),
    ]);

    const obsByProduct = new Map();
    for (const o of allObs) {
      if (!obsByProduct.has(o.productId)) obsByProduct.set(o.productId, []);
      obsByProduct.get(o.productId).push(o);
    }

    const estByProduct = new Map();
    for (const e of allEstimates) {
      if (!estByProduct.has(e.productId)) estByProduct.set(e.productId, {});
      estByProduct.get(e.productId)[e.period] = e;
    }

    let items = products.map((p) => {
      const obsList = obsByProduct.get(p._id) || [];
      const latest = obsList[0] || null;
      const estimates = estByProduct.get(p._id) || {};
      return {
        ...p,
        observationCount: obsList.length,
        latestObservation: latest,
        estimates: { '7d': estimates['7d'] || null, '30d': estimates['30d'] || null },
      };
    });

    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      items = items.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          (p.sellerName || '').toLowerCase().includes(q) ||
          p.darazProductId.toLowerCase().includes(q),
      );
    }
    if (confidence && confidence !== 'all') {
      items = items.filter((p) => p.estimates['7d']?.confidenceLevel === confidence);
    }

    res.json({
      success: true,
      data: {
        dataType: 'estimated_competitor_intelligence',
        disclaimer: DATA_DISCLAIMER.COMPETITOR_ESTIMATE,
        grossRevenueNote: DATA_DISCLAIMER.GROSS_REVENUE_NOTE,
        products: items,
      },
    });
  }),
);

competitorsRouter.get(
  '/products/:darazProductId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { darazProductId } = req.params;

    const product =
      (await db.findOne(COLLECTIONS.PRODUCTS, { darazProductId })) ||
      (await db.findById(COLLECTIONS.PRODUCTS, darazProductId));

    if (!product) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'PRODUCT_NOT_TRACKED',
          message: 'No historical observations found for this Daraz product yet.',
        },
      });
    }

    const [observations, estimatesDocs, seller] = await Promise.all([
      db.find(COLLECTIONS.PRODUCT_OBSERVATIONS, { productId: product._id }, { sort: { observedAt: 1 } }),
      db.find(COLLECTIONS.SALES_ESTIMATES, { productId: product._id }),
      product.sellerId ? db.findById(COLLECTIONS.SELLERS, product.sellerId) : null,
    ]);

    const estimates = {};
    for (const e of estimatesDocs) estimates[e.period] = e;

    res.json({
      success: true,
      data: {
        dataType: 'estimated_competitor_intelligence',
        disclaimer: DATA_DISCLAIMER.COMPETITOR_ESTIMATE,
        grossRevenueNote: DATA_DISCLAIMER.GROSS_REVENUE_NOTE,
        product,
        seller,
        observationCount: observations.length,
        latestObservation: observations[observations.length - 1] || null,
        observations,
        estimates: { '7d': estimates['7d'] || null, '30d': estimates['30d'] || null },
      },
    });
  }),
);

competitorsRouter.delete(
  '/products/:productId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const product =
      (await db.findById(COLLECTIONS.PRODUCTS, req.params.productId)) ||
      (await db.findOne(COLLECTIONS.PRODUCTS, { darazProductId: req.params.productId }));
    if (!product) throw notFound('Competitor product not found.');

    await Promise.all([
      db.deleteMany(COLLECTIONS.PRODUCT_OBSERVATIONS, { productId: product._id }),
      db.deleteMany(COLLECTIONS.SALES_ESTIMATES, { productId: product._id }),
      db.deleteById(COLLECTIONS.PRODUCTS, product._id),
    ]);

    res.json({ success: true, data: { deleted: true } });
  }),
);

competitorsRouter.get(
  '/sellers',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const [sellers, sellerObs, products] = await Promise.all([
      db.find(COLLECTIONS.SELLERS, {}, { sort: { updatedAt: -1 } }),
      db.find(COLLECTIONS.SELLER_OBSERVATIONS, {}, { sort: { observedAt: -1 } }),
      db.find(COLLECTIONS.PRODUCTS, {}),
    ]);

    const items = sellers.map((s) => {
      const obs = sellerObs.filter((o) => o.sellerId === s._id);
      const trackedProducts = products.filter((p) => p.sellerId === s._id);
      return {
        ...s,
        trackedProductCount: trackedProducts.length,
        latestObservation: obs[0] || null,
      };
    });

    res.json({
      success: true,
      data: {
        dataType: 'estimated_competitor_intelligence',
        disclaimer: DATA_DISCLAIMER.COMPETITOR_ESTIMATE,
        sellers: items,
      },
    });
  }),
);
