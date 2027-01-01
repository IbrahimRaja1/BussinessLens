/**
 * Pure Daraz Pakistan URL & public text parsing helpers.
 * Shared across API, Web App, and tests.
 */

const DARAZ_HOST_RE = /(^|\.)daraz\.pk$/i;

export function isDarazUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return DARAZ_HOST_RE.test(parsed.hostname);
  } catch {
    return false;
  }
}

export function classifyDarazPage(rawUrl) {
  if (!isDarazUrl(rawUrl)) return 'unsupported';
  try {
    const { pathname } = new URL(rawUrl);
    if (/\/products\/.*-i\d+/i.test(pathname)) return 'product';
    if (/\/shop\/[^/]+/i.test(pathname)) return 'seller';
    return 'unsupported';
  } catch {
    return 'unsupported';
  }
}

export function extractDarazProductId(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const match = rawUrl.match(/-i(\d+)(?:-s\d+)?\.html/i) || rawUrl.match(/[?&]itemId=(\d+)/i);
  return match ? match[1] : null;
}

export function extractDarazVariantId(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const match = rawUrl.match(/-i\d+-s(\d+)\.html/i) || rawUrl.match(/[?&]skuId=(\d+)/i);
  return match ? match[1] : null;
}

export function extractDarazSellerSlug(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const match = rawUrl.match(/\/shop\/([^/?#]+)/i);
  return match ? decodeURIComponent(match[1]) : null;
}

/**
 * Parse PKR price strings like "Rs. 1,499", "PKR 2,500.00", "1499".
 * Returns null (never 0) when missing or unparseable.
 */
export function parsePkrPrice(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) / 100 : null;
  }
  const cleaned = String(value).replace(/Rs\.?|PKR|,/gi, '').trim();
  const match = cleaned.match(/(\d+(?:\.\d{1,2})?)/);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) && num >= 0 ? Math.round(num * 100) / 100 : null;
}

/**
 * Parse publicly displayed Daraz sold counts such as:
 *   "1.2K sold" -> { value: 1200, isRounded: true, rawText: "1.2K sold" }
 *   "438 Sold"  -> { value: 438, isRounded: false, rawText: "438 Sold" }
 *   "" / null   -> { value: null, isRounded: false, rawText: null }
 */
export function parseDisplayedSoldCount(raw) {
  if (raw === null || raw === undefined || raw === '') {
    return { value: null, isRounded: false, rawText: null };
  }
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0) {
      return { value: null, isRounded: false, rawText: null };
    }
    const rounded = raw >= 1000 && raw % 100 === 0;
    return { value: Math.round(raw), isRounded: rounded, rawText: String(raw) };
  }
  const rawText = String(raw).trim();
  const match = rawText.match(/(\d+(?:\.\d+)?)\s*([kKmM])?\s*\+?\s*(?:sold|orders)?/i);
  if (!match) {
    return { value: null, isRounded: false, rawText };
  }
  const base = Number(match[1]);
  if (!Number.isFinite(base) || base < 0) {
    return { value: null, isRounded: false, rawText };
  }
  const suffix = (match[2] || '').toLowerCase();
  const hasPlus = rawText.includes('+');
  if (suffix === 'k') {
    return { value: Math.round(base * 1000), isRounded: true, rawText };
  }
  if (suffix === 'm') {
    return { value: Math.round(base * 1_000_000), isRounded: true, rawText };
  }
  return {
    value: Math.round(base),
    isRounded: hasPlus,
    rawText,
  };
}

export function normalizeCanonicalUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    u.hash = '';
    const keepParams = ['itemId', 'skuId'];
    const next = new URLSearchParams();
    for (const key of keepParams) {
      if (u.searchParams.has(key)) next.set(key, u.searchParams.get(key));
    }
    u.search = next.toString();
    return u.toString();
  } catch {
    return rawUrl;
  }
}
