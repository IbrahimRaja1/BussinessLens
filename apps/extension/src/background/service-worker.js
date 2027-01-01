import { DEFAULT_API_BASE, STORAGE_KEYS } from '../shared/config.js';

async function getConfig() {
  const stored = await chrome.storage.local.get([STORAGE_KEYS.API_BASE, STORAGE_KEYS.JWT_TOKEN, STORAGE_KEYS.USER, STORAGE_KEYS.AUTO_SYNC]);
  return {
    apiBase: (stored[STORAGE_KEYS.API_BASE] || DEFAULT_API_BASE).replace(/\/$/, ''),
    token: stored[STORAGE_KEYS.JWT_TOKEN] || null,
    user: stored[STORAGE_KEYS.USER] || null,
    autoSync: Boolean(stored[STORAGE_KEYS.AUTO_SYNC] ?? true),
  };
}

async function apiFetch(path, { method = 'GET', body, tokenOverride = undefined } = {}) {
  const cfg = await getConfig();
  const token = tokenOverride !== undefined ? tokenOverride : cfg.token;
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${cfg.apiBase}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  const data = await res.json().catch(() => null);
  if (res.status === 401 && path !== '/auth/login' && token) {
    await chrome.storage.local.remove([STORAGE_KEYS.JWT_TOKEN, STORAGE_KEYS.USER]);
    throw new Error('Session expired. Please reconnect your BusinessLens account in Settings.');
  }
  if (!res.ok || !data?.success) {
    const details = Array.isArray(data?.error?.details)
      ? data.error.details.map((d) => `${d.path}: ${d.message}`).join('; ')
      : '';
    const baseMsg = data?.error?.message || `Backend error (${res.status})`;
    throw new Error(details ? `${baseMsg} (${details})` : baseMsg);
  }
  return data.data;
}

function sanitizeProductBody(payload) {
  const rawRating = payload.rating !== null && payload.rating !== undefined && payload.rating !== ''
    ? Number(payload.rating)
    : null;
  const rating = rawRating !== null && Number.isFinite(rawRating) && rawRating >= 0 && rawRating <= 5
    ? Math.round(rawRating * 10) / 10
    : null;

  const rawReviews = payload.reviewCount !== null && payload.reviewCount !== undefined && payload.reviewCount !== ''
    ? Number(payload.reviewCount)
    : null;
  const reviewCount = rawReviews !== null && Number.isFinite(rawReviews) && rawReviews >= 0
    ? Math.round(rawReviews)
    : null;

  const validSellerUrl = payload.sellerUrl && /^https?:\/\//i.test(String(payload.sellerUrl))
    ? String(payload.sellerUrl)
    : null;

  return {
    darazProductId: payload.darazProductId ? String(payload.darazProductId).slice(0, 60) : undefined,
    productUrl: String(payload.productUrl || '').trim(),
    title: String(payload.title || 'Daraz Product').trim().slice(0, 290),
    variantIdentifier: payload.variantIdentifier ? String(payload.variantIdentifier).slice(0, 80) : null,
    sellerName: payload.sellerName ? String(payload.sellerName).trim().slice(0, 115) : null,
    darazSellerId: payload.darazSellerId ? String(payload.darazSellerId).trim().slice(0, 75) : null,
    sellerUrl: validSellerUrl,
    observedPrice: payload.observedPrice ?? null,
    displayedSoldCount: payload.displayedSoldCount ?? null,
    rating,
    reviewCount,
    availability: payload.availability ? String(payload.availability).trim().slice(0, 60) : null,
    source: 'chrome_extension',
    observedAt: payload.capturedAt || new Date().toISOString(),
  };
}

async function setBadge(text, color) {
  try {
    await chrome.action.setBadgeText({ text });
    if (color) await chrome.action.setBadgeBackgroundColor({ color });
  } catch { /* ignore */ }
}

async function syncSnapshot(payload) {
  const cfg = await getConfig();
  if (!cfg.token) return { synced: false, reason: 'not_authenticated' };
  if (payload?.pageType === 'product' && payload.title && payload.productUrl) {
    const result = await apiFetch('/competitors/observations/product', {
      method: 'POST',
      body: sanitizeProductBody(payload),
    });
    await chrome.storage.local.set({ [STORAGE_KEYS.LAST_SYNC_RESULT]: result });
    await setBadge('OK', '#059669');
    return { synced: true, result };
  }
  if (payload?.pageType === 'seller' && payload.sellerName && payload.sellerUrl) {
    const cleanProducts = (payload.products || [])
      .slice(0, 20)
      .filter((p) => p && p.productUrl && p.title)
      .map((p) => sanitizeProductBody({ ...p, capturedAt: payload.capturedAt }));
    const rawRating = payload.rating !== null && payload.rating !== undefined && payload.rating !== ''
      ? Number(payload.rating)
      : null;
    const rating = rawRating !== null && Number.isFinite(rawRating) && rawRating >= 0 && rawRating <= 5
      ? Math.round(rawRating * 10) / 10
      : null;
    const result = await apiFetch('/competitors/observations/seller', {
      method: 'POST',
      body: {
        darazSellerId: payload.darazSellerId ? String(payload.darazSellerId).trim().slice(0, 75) : undefined,
        sellerName: String(payload.sellerName).trim().slice(0, 115),
        sellerUrl: String(payload.sellerUrl).trim(),
        observedProductCount:
          typeof payload.observedProductCount === 'number' && Number.isFinite(payload.observedProductCount)
            ? Math.max(0, Math.round(payload.observedProductCount))
            : null,
        rating,
        products: cleanProducts,
        source: 'chrome_extension',
        observedAt: payload.capturedAt || new Date().toISOString(),
      },
    });
    await chrome.storage.local.set({ [STORAGE_KEYS.LAST_SYNC_RESULT]: result });
    await setBadge('SLR', '#d97706');
    return { synced: true, result };
  }
  return { synced: false, reason: 'unsupported_page' };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    switch (message?.type) {
      case 'PAGE_DETECTED': {
        const payload = message.payload;
        await chrome.storage.local.set({ [STORAGE_KEYS.LAST_SNAPSHOT]: payload });
        if (payload?.pageType === 'product' || payload?.pageType === 'seller') {
          await setBadge('PK', '#f85606');
          const cfg = await getConfig();
          if (cfg.autoSync && cfg.token) {
            try { await syncSnapshot(payload); } catch { await setBadge('!', '#e11d48'); }
          }
        } else if (payload?.pageType === 'catalog' && payload.productCount > 0) {
          await setBadge(String(Math.min(payload.productCount, 99)), '#f85606');
        } else {
          await setBadge('', '#64748b');
        }
        sendResponse({ ok: true });
        break;
      }
      case 'SYNC_CATALOG_BATCH': {
        const cfg = await getConfig();
        if (!cfg.token) {
          sendResponse({ ok: true, synced: false, reason: 'not_authenticated' });
          break;
        }
        const items = (message.products || []).slice(0, 25);
        let saved = 0;
        let deduplicated = 0;
        let failed = 0;
        for (const item of items) {
          try {
            const res = await apiFetch('/competitors/observations/product', {
              method: 'POST',
              body: sanitizeProductBody(item),
            });
            if (res.deduplicated) deduplicated += 1;
            else saved += 1;
          } catch {
            failed += 1;
          }
        }
        await setBadge('OK', '#059669');
        sendResponse({ ok: true, synced: true, saved, deduplicated, failed, total: items.length });
        break;
      }
      case 'SYNC_SNAPSHOT':
        sendResponse({ ok: true, ...(await syncSnapshot(message.payload)) });
        break;
      case 'FETCH_PRODUCT_INSIGHTS':
        sendResponse({ ok: true, data: await apiFetch(`/competitors/products/${encodeURIComponent(message.darazProductId)}`) });
        break;
      case 'LOGIN': {
        const data = await apiFetch('/auth/login', { method: 'POST', body: { email: message.email, password: message.password }, tokenOverride: null });
        await chrome.storage.local.set({ [STORAGE_KEYS.JWT_TOKEN]: data.token, [STORAGE_KEYS.USER]: data.user });
        sendResponse({ ok: true, user: data.user });
        break;
      }
      case 'LOGOUT':
        await chrome.storage.local.remove([STORAGE_KEYS.JWT_TOKEN, STORAGE_KEYS.USER]);
        sendResponse({ ok: true });
        break;
      case 'CHECK_HEALTH':
        sendResponse({ ok: true, data: await apiFetch('/admin/health', { tokenOverride: null }) });
        break;
      case 'GET_STATUS': {
        const cfg = await getConfig();
        sendResponse({ ok: true, authenticated: Boolean(cfg.token), user: cfg.user, apiBase: cfg.apiBase, autoSync: cfg.autoSync });
        break;
      }
      default:
        sendResponse({ ok: false, error: 'Unknown message type.' });
    }
  })().catch((err) => sendResponse({ ok: false, error: err?.message || 'Unexpected extension error.' }));
  return true;
});
