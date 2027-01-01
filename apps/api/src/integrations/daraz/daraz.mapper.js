import { DATA_SOURCES } from '@businesslens/shared';

function toNullableNumber(val) {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

const STATUS_PRIORITY = {
  delivered: 8,
  shipped: 7,
  ready_to_ship: 6,
  packed: 5,
  pending: 4,
  returned: 3,
  failed_delivery: 2,
  cancelled: 1,
};

function normalizeOrderStatus(rawStatus) {
  if (!rawStatus) return 'pending';
  const s = String(rawStatus).toLowerCase().trim().replace(/\s+/g, '_');
  const map = {
    unpaid: 'pending',
    pending: 'pending',
    confirmed: 'pending',
    topack: 'pending',
    packed: 'packed',
    toship: 'ready_to_ship',
    ready_to_ship: 'ready_to_ship',
    ready_to_ship_pending: 'ready_to_ship',
    shipped: 'shipped',
    in_transit: 'shipped',
    delivered: 'delivered',
    completed: 'delivered',
    info_st_domestic_delivered: 'delivered',
    canceled: 'cancelled',
    cancelled: 'cancelled',
    returned: 'returned',
    shipped_back: 'returned',
    shipped_back_success: 'returned',
    failed: 'failed_delivery',
    failed_delivery: 'failed_delivery',
    lost_by_3pl: 'failed_delivery',
    damaged_by_3pl: 'failed_delivery',
  };
  return map[s] || s;
}

function pickPrimaryOrderStatus(statuses = [], fallbackStatus = null) {
  const candidates = (Array.isArray(statuses) && statuses.length > 0 ? statuses : [fallbackStatus])
    .filter(Boolean)
    .map(normalizeOrderStatus);
  if (candidates.length === 0) return 'pending';
  return candidates.sort((a, b) => (STATUS_PRIORITY[b] || 0) - (STATUS_PRIORITY[a] || 0))[0];
}

const URDU_SCRIPT_RE = /[\u0600-\u06FF]/;

function titleFromDarazUrl(url) {
  if (!url || typeof url !== 'string') return null;
  const match = url.match(/\/products\/([^/?#]+?)(?:-i\d+(?:-s\d+)?)?\.html/i);
  if (!match || !match[1]) return null;
  const words = decodeURIComponent(match[1])
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!words || URDU_SCRIPT_RE.test(words)) return null;
  return words.replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

function pickEnglishProductTitle(item, attrs = {}, primarySku = {}) {
  const englishCandidates = [
    attrs.name_en,
    attrs.product_name_en,
    attrs.title_en,
    item.title_en,
    primarySku.name_en,
  ].filter((v) => typeof v === 'string' && v.trim() && !URDU_SCRIPT_RE.test(v));
  if (englishCandidates.length > 0) return englishCandidates[0].trim();

  const generalCandidates = [attrs.name, item.title].filter(
    (v) => typeof v === 'string' && v.trim(),
  );
  const nonUrdu = generalCandidates.find((v) => !URDU_SCRIPT_RE.test(v));
  if (nonUrdu) return nonUrdu.trim();

  const fromUrl = titleFromDarazUrl(primarySku.Url || primarySku.url || item.url);
  if (fromUrl) return fromUrl;

  return generalCandidates[0]?.trim() || 'Untitled Daraz Product';
}

function extractVariantName(skuObj = {}, totalSkus = 1) {
  const parts = [];
  if (skuObj.saleProp && typeof skuObj.saleProp === 'object') {
    for (const val of Object.values(skuObj.saleProp)) {
      if (val !== null && val !== undefined && String(val).trim()) {
        parts.push(String(val).trim());
      }
    }
  }
  for (const key of ['color_family', 'size', 'Variation', 'variation', 'flavor', 'volume', 'material']) {
    const val = skuObj[key];
    if (val !== null && val !== undefined && String(val).trim()) {
      const s = String(val).trim();
      if (!parts.includes(s)) parts.push(s);
    }
  }
  if (parts.length > 0) return parts.join(' / ');
  if (totalSkus > 1 && skuObj.SellerSku) return String(skuObj.SellerSku);
  return null;
}

export function mapDarazProducts(payload, { storeId, userId, source = DATA_SOURCES.DARAZ_OPEN_API }) {
  const products = payload?.data?.products || [];
  const rows = [];

  for (const item of products) {
    const attrs = item.attributes || {};
    const skus = Array.isArray(item.skus) && item.skus.length > 0 ? item.skus : [{}];
    const baseTitle = pickEnglishProductTitle(item, attrs, skus[0]);
    const category = attrs.brand || item.primary_category || null;
    const itemImage = Array.isArray(item.images) && item.images[0] ? item.images[0] : null;

    for (let i = 0; i < skus.length; i++) {
      const skuObj = skus[i] || {};
      const skuCode = String(
        skuObj.SellerSku || skuObj.ShopSku || skuObj.SkuId || `${item.item_id}-V${i + 1}`,
      );
      const skuImage =
        Array.isArray(skuObj.Images) && skuObj.Images[0] ? skuObj.Images[0] : itemImage;
      const variantName = extractVariantName(skuObj, skus.length);

      rows.push({
        storeId,
        userId,
        darazItemId: String(item.item_id ?? skuObj.SkuId ?? ''),
        sku: skuCode,
        shopSku: skuObj.ShopSku ? String(skuObj.ShopSku) : null,
        skuId: skuObj.SkuId ? String(skuObj.SkuId) : null,
        variantName,
        title: baseTitle,
        category,
        price: toNullableNumber(skuObj.special_price ?? skuObj.price),
        costPrice: null,
        stockQuantity: toNullableNumber(skuObj.quantity ?? skuObj.Available),
        unitsSold: toNullableNumber(skuObj.sold_count ?? item.sold_count),
        revenue: null,
        status: String(skuObj.Status || item.status || 'active').toLowerCase(),
        source,
        imageUrl: skuImage,
      });
    }
  }
  return rows;
}

export function mapDarazOrders(payload, { storeId, userId, source = DATA_SOURCES.DARAZ_OPEN_API }) {
  const orders = payload?.data?.orders || [];
  return orders.map((o) => {
    const statuses = Array.isArray(o.statuses) ? o.statuses : [];
    const status = pickPrimaryOrderStatus(statuses, o.status);
    return {
      storeId,
      userId,
      darazOrderId: String(o.order_id ?? o.order_number),
      orderNumber: String(o.order_number ?? o.order_id),
      status,
      rawStatuses: statuses,
      itemCount: toNullableNumber(o.items_count),
      orderTotal: toNullableNumber(o.price),
      currency: o.currency || 'PKR',
      primarySku: o.primary_sku || null,
      primaryProductTitle: o.primary_product_title || null,
      orderedAt: o.created_at ? new Date(o.created_at).toISOString() : new Date().toISOString(),
      source,
    };
  });
}
