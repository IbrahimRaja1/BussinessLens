import { Router } from 'express';
import { z } from 'zod';
import { getDb, COLLECTIONS } from '../../db/index.js';
import { notFound } from '../../core/errors.js';
import { asyncHandler } from '../../core/middleware/asyncHandler.js';
import { requireAuth } from '../../core/middleware/auth.js';
import { validate } from '../../core/middleware/validate.js';

function dayKey(iso) {
  return String(iso).slice(0, 10);
}

function getDateRangeDays(range) {
  if (range === '7d') return 7;
  if (range === '90d') return 90;
  if (range === '180d' || range === 'all') return 180;
  return 30;
}

export const analyticsRouter = Router();

analyticsRouter.get(
  '/dashboard',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const days = getDateRangeDays(req.query.range);
    const cutoffIso = new Date(Date.now() - days * 86400_000).toISOString();

    const stores = await db.find(COLLECTIONS.STORES, { userId: req.user.id });
    const activeStore = stores.find((s) => s.connectionStatus === 'connected') || stores[0] || null;

    if (!activeStore) {
      return res.json({
        success: true,
        data: {
          connected: false,
          store: null,
          dataType: 'actual_personal_store',
          kpis: {
            totalSales: null,
            totalOrders: null,
            averageOrderValue: null,
            deliveredOrders: null,
            lowStockCount: null,
            unavailableInventoryCount: null,
          },
          orderStatusBreakdown: [],
          salesTrend: [],
          bestSellingProducts: [],
        },
      });
    }

    const [allOrders, products] = await Promise.all([
      db.find(COLLECTIONS.STORE_ORDERS, { storeId: activeStore._id, userId: req.user.id }),
      db.find(COLLECTIONS.STORE_PRODUCTS, { storeId: activeStore._id, userId: req.user.id }),
    ]);

    const orders = allOrders.filter((o) => o.orderedAt >= cutoffIso);
    const validSalesOrders = orders.filter(
      (o) => o.status !== 'cancelled' && o.status !== 'returned' && typeof o.orderTotal === 'number',
    );
    const hasMissingOrderTotals = orders.some(
      (o) => o.status !== 'cancelled' && o.status !== 'returned' && o.orderTotal === null,
    );

    const totalSales =
      orders.length === 0
        ? 0
        : Math.round(validSalesOrders.reduce((sum, o) => sum + o.orderTotal, 0) * 100) / 100;
    const totalOrders = orders.length;
    const deliveredOrders = orders.filter((o) => o.status === 'delivered').length;
    const averageOrderValue =
      validSalesOrders.length > 0 ? Math.round((totalSales / validSalesOrders.length) * 100) / 100 : null;

    const knownStockProducts = products.filter((p) => typeof p.stockQuantity === 'number');
    const lowStockCount = knownStockProducts.filter((p) => p.stockQuantity > 0 && p.stockQuantity <= 15).length;
    const outOfStockCount = knownStockProducts.filter((p) => p.stockQuantity === 0).length;
    const unavailableInventoryCount = products.filter((p) => p.stockQuantity === null).length;

    const statusMap = new Map();
    for (const o of orders) {
      statusMap.set(o.status, (statusMap.get(o.status) || 0) + 1);
    }
    const orderStatusBreakdown = [...statusMap.entries()]
      .map(([status, count]) => ({ status, count }))
      .sort((a, b) => b.count - a.count);

    const trendMap = new Map();
    for (let i = days - 1; i >= 0; i--) {
      const key = new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10);
      trendMap.set(key, { date: key, sales: 0, orders: 0 });
    }
    for (const o of orders) {
      const key = dayKey(o.orderedAt);
      const bucket = trendMap.get(key) || { date: key, sales: 0, orders: 0 };
      bucket.orders += 1;
      if (o.status !== 'cancelled' && o.status !== 'returned' && typeof o.orderTotal === 'number') {
        bucket.sales = Math.round((bucket.sales + o.orderTotal) * 100) / 100;
      }
      trendMap.set(key, bucket);
    }
    const salesTrend = [...trendMap.values()].sort((a, b) => a.date.localeCompare(b.date));

    const bestSellingProducts = [...products]
      .sort((a, b) => (b.revenue ?? -1) - (a.revenue ?? -1) || (b.unitsSold ?? -1) - (a.unitsSold ?? -1))
      .slice(0, 5)
      .map((p) => ({
        id: p._id,
        sku: p.sku,
        title: p.title,
        price: p.price,
        stockQuantity: p.stockQuantity,
        unitsSold: p.unitsSold,
        revenue: p.revenue,
        status: p.status,
      }));

    res.json({
      success: true,
      data: {
        connected: activeStore.connectionStatus === 'connected',
        store: {
          id: activeStore._id,
          storeName: activeStore.storeName,
          sellerId: activeStore.sellerId,
          connectionStatus: activeStore.connectionStatus,
          mode: activeStore.mode,
          lastSyncedAt: activeStore.lastSyncedAt,
        },
        range: `${days}d`,
        dataType: 'actual_personal_store',
        dataQuality: { hasMissingOrderTotals, unavailableInventoryCount },
        kpis: {
          totalSales,
          totalOrders,
          averageOrderValue,
          deliveredOrders,
          lowStockCount,
          outOfStockCount,
          unavailableInventoryCount,
          totalProducts: products.length,
        },
        orderStatusBreakdown,
        salesTrend,
        bestSellingProducts,
      },
    });
  }),
);

analyticsRouter.get(
  '/orders',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { status, from, to, search, limit = '100' } = req.query;

    const filter = { userId: req.user.id };
    if (status && status !== 'all') filter.status = String(status);
    if (from || to) {
      filter.orderedAt = {};
      if (from) filter.orderedAt.$gte = new Date(String(from)).toISOString();
      if (to) {
        const end = new Date(String(to));
        end.setUTCHours(23, 59, 59, 999);
        filter.orderedAt.$lte = end.toISOString();
      }
    }

    let orders = await db.find(COLLECTIONS.STORE_ORDERS, filter, {
      sort: { orderedAt: -1 },
      limit: Math.min(250, Math.max(1, Number(limit) || 100)),
    });

    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      orders = orders.filter(
        (o) =>
          o.darazOrderId.toLowerCase().includes(q) ||
          (o.primarySku || '').toLowerCase().includes(q) ||
          (o.primaryProductTitle || '').toLowerCase().includes(q),
      );
    }

    const totalRevenue = orders
      .filter((o) => o.status !== 'cancelled' && o.status !== 'returned' && typeof o.orderTotal === 'number')
      .reduce((s, o) => s + o.orderTotal, 0);

    const statusCounts = {};
    for (const o of orders) statusCounts[o.status] = (statusCounts[o.status] || 0) + 1;

    res.json({
      success: true,
      data: {
        dataType: 'actual_personal_store',
        summary: {
          count: orders.length,
          netOrderValue: Math.round(totalRevenue * 100) / 100,
          statusCounts,
        },
        orders,
      },
    });
  }),
);

analyticsRouter.get(
  '/products',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { category, stockFilter, search } = req.query;

    let products = await db.find(COLLECTIONS.STORE_PRODUCTS, { userId: req.user.id }, {
      sort: { revenue: -1 },
    });

    const categories = [...new Set(products.map((p) => p.category).filter(Boolean))].sort();

    if (category && category !== 'all') {
      products = products.filter((p) => p.category === category);
    }
    if (stockFilter === 'low') {
      products = products.filter((p) => typeof p.stockQuantity === 'number' && p.stockQuantity > 0 && p.stockQuantity <= 15);
    } else if (stockFilter === 'out') {
      products = products.filter((p) => p.stockQuantity === 0);
    } else if (stockFilter === 'unavailable') {
      products = products.filter((p) => p.stockQuantity === null);
    }
    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      products = products.filter(
        (p) => p.title.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q),
      );
    }

    const totalKnownUnits = products.reduce(
      (s, p) => s + (typeof p.unitsSold === 'number' ? p.unitsSold : 0),
      0,
    );
    const totalKnownRevenue = products.reduce(
      (s, p) => s + (typeof p.revenue === 'number' ? p.revenue : 0),
      0,
    );

    res.json({
      success: true,
      data: {
        dataType: 'actual_personal_store',
        categories,
        summary: {
          productCount: products.length,
          totalKnownUnits,
          totalKnownRevenue: Math.round(totalKnownRevenue * 100) / 100,
          lowStockCount: products.filter(
            (p) => typeof p.stockQuantity === 'number' && p.stockQuantity > 0 && p.stockQuantity <= 15,
          ).length,
          unavailableStockCount: products.filter((p) => p.stockQuantity === null).length,
        },
        products,
      },
    });
  }),
);

const updateCostSchema = z.object({
  costPrice: z.union([z.number().min(0).max(10_000_000), z.null()]),
});

analyticsRouter.patch(
  '/products/:productId/cost',
  requireAuth,
  validate(updateCostSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const product = await db.findById(COLLECTIONS.STORE_PRODUCTS, req.params.productId);
    if (!product || product.userId !== req.user.id) {
      throw notFound('Store product not found.');
    }
    const updated = await db.updateById(COLLECTIONS.STORE_PRODUCTS, product._id, {
      costPrice: req.body.costPrice === null ? null : Math.round(req.body.costPrice * 100) / 100,
    });
    res.json({ success: true, data: { product: updated } });
  }),
);
