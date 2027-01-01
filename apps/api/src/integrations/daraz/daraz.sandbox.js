import { DATA_SOURCES } from '@businesslens/shared';

export function createSandboxTokens(sellerSlug = 'lahore-tech-hub') {
  const now = Date.now();
  return {
    access_token: `sbx_at_${sellerSlug}_${now}`,
    refresh_token: `sbx_rt_${sellerSlug}_${now}`,
    expires_in: 7 * 24 * 3600,
    refresh_expires_in: 30 * 24 * 3600,
    account_id: `PK-SBX-${sellerSlug.toUpperCase().slice(0, 8)}`,
    store_name: 'Lahore Tech Hub (Sandbox)',
  };
}

export function buildSandboxStoreCatalog({ storeId, userId }) {
  const now = Date.now();
  const dayMs = 86400_000;

  const catalog = [
    { darazItemId: '412890101', sku: 'LTH-TWS-PRO', title: 'AirPro M10 Wireless Bluetooth Earbuds with Power Bank Case', category: 'Audio', price: 1650, costPrice: 890, stockQuantity: 142, unitsSold: 186, revenue: 306900, status: 'active' },
    { darazItemId: '412890102', sku: 'LTH-GAN-65W', title: '65W GaN Fast USB-C Wall Charger (PD 3.0 Dual Port)', category: 'Chargers', price: 2890, costPrice: 1620, stockQuantity: 64, unitsSold: 94, revenue: 271660, status: 'active' },
    { darazItemId: '412890103', sku: 'LTH-STAND-ALU', title: 'Foldable Aluminum Laptop Stand - Ergonomic 6-Level', category: 'Accessories', price: 2150, costPrice: 1100, stockQuantity: 18, unitsSold: 72, revenue: 154800, status: 'active' },
    { darazItemId: '412890104', sku: 'LTH-RING-10', title: '10-Inch LED Ring Light with Tripod Stand & Phone Holder', category: 'Photography', price: 1999, costPrice: 1050, stockQuantity: 8, unitsSold: 61, revenue: 121939, status: 'active' },
    { darazItemId: '412890105', sku: 'LTH-HUB-7IN1', title: '7-in-1 Type-C Hub Adapter (4K HDMI, USB 3.0, SD/TF)', category: 'Accessories', price: 3450, costPrice: 1950, stockQuantity: 37, unitsSold: 48, revenue: 165600, status: 'active' },
    { darazItemId: '412890106', sku: 'LTH-KB-MINI', title: 'Wireless Rechargeable Backlit Mini Keyboard & Touchpad', category: 'Peripherals', price: 1850, costPrice: 980, stockQuantity: 0, unitsSold: 39, revenue: 72150, status: 'out_of_stock' },
    { darazItemId: '412890107', sku: 'LTH-SMART-W9', title: 'Ultra S9 Smart Watch 2.0" AMOLED Bluetooth Calling', category: 'Wearables', price: 3999, costPrice: 2350, stockQuantity: 29, unitsSold: 53, revenue: 211947, status: 'active' },
    { darazItemId: '412890108', sku: 'LTH-CABLE-3M', title: 'Braided 100W USB-C to USB-C Fast Charging Cable (2m)', category: 'Chargers', price: 750, costPrice: 290, stockQuantity: 210, unitsSold: 141, revenue: 105750, status: 'active' },
    { darazItemId: '412890109', sku: 'LTH-COOL-PAD', title: 'Dual-Fan RGB Gaming Laptop Cooling Pad', category: 'Peripherals', price: 2590, costPrice: null, stockQuantity: null, unitsSold: 24, revenue: 62160, status: 'active' },
    { darazItemId: '412890110', sku: 'LTH-MIC-LAV', title: 'Wireless Dual Lavalier Collar Microphone for Vlogging', category: 'Audio', price: 2290, costPrice: 1200, stockQuantity: 11, unitsSold: 43, revenue: 98470, status: 'active' },
  ].map((p) => ({
    ...p,
    storeId,
    userId,
    source: DATA_SOURCES.DARAZ_SANDBOX,
    imageUrl: null,
  }));

  let seed = 20261229;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const statusWeights = [
    ['delivered', 0.6],
    ['shipped', 0.14],
    ['ready_to_ship', 0.08],
    ['packed', 0.05],
    ['pending', 0.05],
    ['cancelled', 0.05],
    ['returned', 0.03],
  ];

  const pickStatus = (daysAgo) => {
    if (daysAgo <= 1) {
      const r = rand();
      if (r < 0.35) return 'pending';
      if (r < 0.6) return 'packed';
      if (r < 0.85) return 'ready_to_ship';
      return 'shipped';
    }
    if (daysAgo <= 3 && rand() < 0.5) return 'shipped';
    const r = rand();
    let acc = 0;
    for (const [st, w] of statusWeights) {
      acc += w;
      if (r <= acc) return st;
    }
    return 'delivered';
  };

  const orders = [];
  let seq = 900100;
  for (let daysAgo = 29; daysAgo >= 0; daysAgo--) {
    const dailyOrders = 2 + Math.floor(rand() * 4) + (daysAgo < 7 ? 1 : 0);
    for (let i = 0; i < dailyOrders; i++) {
      seq += 1;
      const product = catalog[Math.floor(rand() * catalog.length)];
      const qty = rand() < 0.8 ? 1 : rand() < 0.95 ? 2 : 3;
      const status = pickStatus(daysAgo);
      const hour = 8 + Math.floor(rand() * 14);
      const orderedAt = new Date(now - daysAgo * dayMs - hour * 600_000).toISOString();
      orders.push({
        storeId,
        userId,
        darazOrderId: `DRZ-PK-${seq}`,
        orderNumber: String(seq),
        status,
        itemCount: qty,
        orderTotal: product.price * qty,
        currency: 'PKR',
        primarySku: product.sku,
        primaryProductTitle: product.title,
        orderedAt,
        source: DATA_SOURCES.DARAZ_SANDBOX,
      });
    }
  }

  return { products: catalog, orders };
}
