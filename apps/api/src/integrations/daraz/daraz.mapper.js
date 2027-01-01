import { DATA_SOURCES } from '@businesslens/shared';

function toNullableNumber(val) {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

function normalizeOrderStatus(rawStatus) {
  if (!rawStatus) return 'pending';
  const s = String(rawStatus).toLowerCase().replace(/\s+/g, '_');
  const map = {
    unpaid: 'pending',
    pending: 'pending',
    packed: 'packed',
    ready_to_ship: 'ready_to_ship',
    shipped: 'shipped',
    delivered: 'delivered',
    canceled: 'cancelled',
    cancelled: 'cancelled',
    returned: 'returned',
    failed: 'failed_delivery',
    failed_delivery: 'failed_delivery',
  };
  return map[s] || s;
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
    const status = normalizeOrderStatus(statuses[0] || o.status);
    return {
      storeId,
      userId,
      darazOrderId: String(o.order_id ?? o.order_number),
      orderNumber: String(o.order_number ?? o.order_id),
      status,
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
