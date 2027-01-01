import { env } from '../../core/env.js';
import { callDarazApi } from './daraz.api.js';

export function buildDarazAuthorizeUrl({ state }) {
  const url = new URL(env.DARAZ_AUTH_URL);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('force_auth', 'true');
  url.searchParams.set('redirect_uri', env.DARAZ_REDIRECT_URI);
  url.searchParams.set('client_id', env.DARAZ_APP_KEY);
  url.searchParams.set('state', state);
  return url.toString();
}

export async function exchangeDarazAuthCode(code) {
  return callDarazApi({
    apiPath: '/auth/token/create',
    params: { code },
    method: 'POST',
  });
}

export async function refreshDarazAccessToken(refreshToken) {
  return callDarazApi({
    apiPath: '/auth/token/refresh',
    params: { refresh_token: refreshToken },
    method: 'POST',
  });
}

export async function fetchDarazSellerInfo(accessToken) {
  return callDarazApi({
    apiPath: '/seller/get',
    accessToken,
  });
}

export async function fetchDarazProducts(accessToken, { offset = 0, limit = 50 } = {}) {
  return callDarazApi({
    apiPath: '/products/get',
    accessToken,
    params: { filter: 'all', offset, limit },
  });
}

export async function fetchAllDarazProducts(accessToken, { maxProducts = 200 } = {}) {
  const pageSize = 50;
  const all = [];
  for (let offset = 0; offset < maxProducts; offset += pageSize) {
    const res = await fetchDarazProducts(accessToken, { offset, limit: pageSize });
    const batch = res?.data?.products || [];
    all.push(...batch);
    if (batch.length < pageSize) break;
  }
  return { data: { products: all } };
}

export async function fetchDarazOrders(accessToken, { createdAfter, offset = 0, limit = 100 } = {}) {
  return callDarazApi({
    apiPath: '/orders/get',
    accessToken,
    params: {
      created_after: createdAfter || new Date(Date.now() - 180 * 86400_000).toISOString(),
      offset,
      limit,
      sort_by: 'created_at',
      sort_direction: 'DESC',
    },
  });
}

export async function fetchAllDarazOrders(accessToken, { days = 180, maxOrders = 500 } = {}) {
  const createdAfter = new Date(Date.now() - days * 86400_000).toISOString();
  const pageSize = 100;
  const all = [];
  for (let offset = 0; offset < maxOrders; offset += pageSize) {
    const res = await fetchDarazOrders(accessToken, { createdAfter, offset, limit: pageSize });
    const batch = res?.data?.orders || [];
    all.push(...batch);
    if (batch.length < pageSize) break;
  }
  return { data: { orders: all } };
}

/**
 * Fetches line items for orders via Daraz /orders/items/get (batch up to 50)
 * and safely handles BOTH response shapes (data: [...] and data: { order_items: [...] }).
 * Falls back to single-order /order/items/get if the batch endpoint errors or returns empty.
 */
export async function fetchDarazOrdersItems(accessToken, orderIds = []) {
  const cleanIds = [...new Set(orderIds.map((id) => String(id).trim()).filter(Boolean))];
  if (cleanIds.length === 0) return [];

  const normalizeBundles = (rawData) => {
    if (!rawData) return [];
    // Shape A: [{ order_id, order_items: [...] }, ...]
    if (Array.isArray(rawData)) return rawData;
    // Shape B: { order_items: [{ order_id, ... }, ...] }
    if (Array.isArray(rawData.order_items)) {
      const grouped = new Map();
      for (const item of rawData.order_items) {
        const oid = String(item.order_id || '');
        if (!grouped.has(oid)) grouped.set(oid, []);
        grouped.get(oid).push(item);
      }
      return [...grouped.entries()].map(([order_id, order_items]) => ({ order_id, order_items }));
    }
    return [];
  };

  const results = [];
  let batchFailed = false;
  const chunkSize = 50;
  for (let i = 0; i < cleanIds.length; i += chunkSize) {
    const chunk = cleanIds.slice(i, i + chunkSize);
    try {
      const res = await callDarazApi({
        apiPath: '/orders/items/get',
        accessToken,
        params: { order_ids: `[${chunk.join(',')}]` },
      });
      results.push(...normalizeBundles(res?.data));
    } catch {
      batchFailed = true;
    }
  }

  // Fallback to single-order /order/items/get if batch failed or returned empty
  if (batchFailed || results.length === 0) {
    const fallbackResults = [];
    for (const oid of cleanIds.slice(0, 40)) {
      try {
        const res = await callDarazApi({
          apiPath: '/order/items/get',
          accessToken,
          params: { order_id: oid },
        });
        const items = Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res?.data?.order_items)
            ? res.data.order_items
            : [];
        if (items.length > 0) {
          fallbackResults.push({ order_id: oid, order_items: items });
        }
      } catch {
        // continue to next order
      }
    }
    if (fallbackResults.length > 0) return fallbackResults;
  }

  return results;
}
