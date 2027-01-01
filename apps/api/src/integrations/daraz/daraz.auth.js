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
 * Fetches line items for up to 50 orders per request via Daraz /orders/items/get.
 * Returns a flat array of { order_id, order_items: [...] } entries.
 */
export async function fetchDarazOrdersItems(accessToken, orderIds = []) {
  const cleanIds = [...new Set(orderIds.map((id) => String(id).trim()).filter(Boolean))];
  if (cleanIds.length === 0) return [];
  const results = [];
  const chunkSize = 50;
  for (let i = 0; i < cleanIds.length; i += chunkSize) {
    const chunk = cleanIds.slice(i, i + chunkSize);
    const res = await callDarazApi({
      apiPath: '/orders/items/get',
      accessToken,
      params: { order_ids: `[${chunk.join(',')}]` },
    });
    const data = res?.data || [];
    if (Array.isArray(data)) results.push(...data);
  }
  return results;
}
