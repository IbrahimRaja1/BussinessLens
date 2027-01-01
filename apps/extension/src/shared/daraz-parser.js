(function initDarazParser(global) {
  function classifyDarazUrl(rawUrl) {
    try {
      const u = new URL(rawUrl);
      if (!/(^|\.)daraz\.pk$/i.test(u.hostname)) return 'unsupported';
      if (/\/products\/.*-i\d+/i.test(u.pathname)) return 'product';
      if (/\/shop\/[^/]+/i.test(u.pathname)) return 'seller';
      if (/\/(cart|checkout|customer|user|login|register|account|helpcenter)/i.test(u.pathname)) {
        return 'unsupported';
      }
      return 'catalog';
    } catch {
      return 'unsupported';
    }
  }
  function extractProductId(rawUrl) {
    const m = String(rawUrl || '').match(/-i(\d+)(?:-s\d+)?\.html/i) || String(rawUrl || '').match(/[?&]itemId=(\d+)/i);
    return m ? m[1] : null;
  }
  function extractVariantId(rawUrl) {
    const m = String(rawUrl || '').match(/-i\d+-s(\d+)\.html/i) || String(rawUrl || '').match(/[?&]skuId=(\d+)/i);
    return m ? m[1] : null;
  }
  function extractSellerSlug(rawUrl) {
    const m = String(rawUrl || '').match(/\/shop\/([^/?#]+)/i);
    return m ? decodeURIComponent(m[1]) : null;
  }
  function parsePrice(text) {
    if (!text) return null;
    const cleaned = String(text).replace(/Rs\.?|PKR|,/gi, '').trim();
    const m = cleaned.match(/(\d+(?:\.\d{1,2})?)/);
    if (!m) return null;
    const n = Number(m[1]);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }
  function parseSoldCount(text) {
    if (!text) return { value: null, raw: null };
    const raw = String(text).trim();
    const m = raw.match(/(\d+(?:\.\d+)?)\s*([kKmM])?\s*\+?\s*(?:sold|orders)?/i);
    if (!m) return { value: null, raw };
    const base = Number(m[1]);
    if (!Number.isFinite(base)) return { value: null, raw };
    const s = (m[2] || '').toLowerCase();
    const value = s === 'k' ? Math.round(base * 1000) : s === 'm' ? Math.round(base * 1e6) : Math.round(base);
    return { value, raw };
  }
  function parseFirstNumber(text) {
    if (!text) return null;
    const m = String(text).replace(/,/g, '').match(/(\d+(?:\.\d+)?)/);
    if (!m) return null;
    const n = Number(m[1]);
    return Number.isFinite(n) ? n : null;
  }
  function textFromSelectors(root, selectors) {
    for (const sel of selectors) {
      const el = root.querySelector(sel);
      if (el && el.textContent && el.textContent.trim()) return el.textContent.trim();
    }
    return null;
  }
  global.BusinessLensParser = { classifyDarazUrl, extractProductId, extractVariantId, extractSellerSlug, parsePrice, parseSoldCount, parseFirstNumber, textFromSelectors };
})(window);
