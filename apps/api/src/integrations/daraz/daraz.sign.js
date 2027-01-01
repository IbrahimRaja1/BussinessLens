import crypto from 'node:crypto';

/**
 * Generates Daraz Open Platform HMAC-SHA256 request signature.
 */
export function signDarazRequest({ apiPath = '', params = {}, appSecret }) {
  if (!appSecret) {
    throw new Error('Daraz App Secret is required for signing requests.');
  }
  const sortedKeys = Object.keys(params)
    .filter((k) => k !== 'sign' && params[k] !== undefined && params[k] !== null)
    .sort();

  const concatenated = apiPath + sortedKeys.map((k) => `${k}${params[k]}`).join('');
  return crypto
    .createHmac('sha256', appSecret)
    .update(concatenated, 'utf8')
    .digest('hex')
    .toUpperCase();
}
