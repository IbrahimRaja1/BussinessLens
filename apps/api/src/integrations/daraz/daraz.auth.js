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

export async function fetchDarazOrders(accessToken, { createdAfter, offset = 0, limit = 50 } = {}) {
  return callDarazApi({
    apiPath: '/orders/get',
    accessToken,
    params: {
      created_after: createdAfter || new Date(Date.now() - 30 * 86400_000).toISOString(),
      offset,
      limit,
      sort_by: 'created_at',
      sort_direction: 'DESC',
    },
  });
}
