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

export function mapDarazProducts(payload, { storeId, userId, source = DATA_SOURCES.DARAZ_OPEN_API }) {
  const products = payload?.data?.products || [];
  const rows = [];

  for (const item of products) {
    const attrs = item.attributes || {};
    const skus = Array.isArray(item.skus) && item.skus.length > 0 ? item.skus : [{}];
    const primarySku = skus[0];
    rows.push({
      storeId,
      userId,
      darazItemId: String(item.item_id ?? primarySku.SkuId ?? ''),
      sku: String(primarySku.SellerSku || item.item_id || 'UNKNOWN-SKU'),
      title: attrs.name || item.title || 'Untitled Daraz Product',
      category: attrs.brand || item.primary_category || null,
      price: toNullableNumber(primarySku.special_price ?? primarySku.price),
      costPrice: null,
      stockQuantity: toNullableNumber(primarySku.quantity ?? primarySku.Available),
      unitsSold: toNullableNumber(primarySku.sold_count ?? item.sold_count),
      revenue: null,
      status: String(item.status || 'active').toLowerCase(),
      source,
      imageUrl: Array.isArray(item.images) && item.images[0] ? item.images[0] : null,
    });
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
