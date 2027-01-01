import { env } from '../../core/env.js';
import { AppError } from '../../core/errors.js';
import { signDarazRequest } from './daraz.sign.js';

export async function callDarazApi({ apiPath, params = {}, accessToken = null, method = 'GET' }) {
  if (!env.HAS_LIVE_DARAZ_CREDENTIALS) {
    throw new AppError(503, 'Live Daraz Open Platform credentials are not configured.', {
      code: 'DARAZ_NOT_CONFIGURED',
    });
  }

  const allParams = {
    app_key: env.DARAZ_APP_KEY,
    timestamp: String(Date.now()),
    sign_method: 'sha256',
    ...(accessToken ? { access_token: accessToken } : {}),
    ...params,
  };

  allParams.sign = signDarazRequest({
    apiPath,
    params: allParams,
    appSecret: env.DARAZ_APP_SECRET,
  });

  const url = new URL(`${env.DARAZ_REGION_BASE_URL.replace(/\/$/, '')}${apiPath}`);
  const fetchOptions = {
    method,
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(env.DARAZ_REQUEST_TIMEOUT_MS),
  };

  if (method === 'GET') {
    for (const [k, v] of Object.entries(allParams)) {
      url.searchParams.set(k, String(v));
    }
  } else {
    fetchOptions.headers['Content-Type'] = 'application/x-www-form-urlencoded';
    fetchOptions.body = new URLSearchParams(
      Object.entries(allParams).map(([k, v]) => [k, String(v)]),
    ).toString();
  }

  let response;
  try {
    response = await fetch(url, fetchOptions);
  } catch (err) {
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
      throw new AppError(504, 'Daraz Open Platform request timed out.', {
        code: 'DARAZ_TIMEOUT',
      });
    }
    throw new AppError(502, 'Unable to reach Daraz Open Platform API.', {
      code: 'DARAZ_NETWORK_ERROR',
    });
  }

  const body = await response.json().catch(() => null);
  if (!response.ok || !body || (body.code && body.code !== '0')) {
    throw new AppError(502, body?.message || 'Daraz API returned an error response.', {
      code: body?.code ? `DARAZ_${body.code}` : 'DARAZ_API_ERROR',
    });
  }

  return body;
}
