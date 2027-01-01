import {
  CONNECTION_STATUS,
  DATA_SOURCES,
  PLATFORM,
  STORE_MODE,
  SYNC_STATUS,
  USER_ROLES,
} from '@businesslens/shared';
import { getDb, COLLECTIONS } from './index.js';
import { hashPassword, encryptSecret } from '../core/crypto.js';
import { logger } from '../core/logger.js';
import {
  buildSandboxStoreCatalog,
  createSandboxTokens,
} from '../integrations/daraz/daraz.sandbox.js';
import { persistEstimatesForProduct } from '../features/competitors/competitors.routes.js';

export const DEMO_CREDENTIALS = Object.freeze({
  sellerEmail: 'seller@businesslens.pk',
  sellerPassword: 'Password123!',
  adminEmail: 'admin@businesslens.pk',
  adminPassword: 'AdminPassword123!',
});

export async function seedDemoData({ force = false } = {}) {
  const db = getDb();
  const existingUser = await db.findOne(COLLECTIONS.USERS, { email: DEMO_CREDENTIALS.sellerEmail });
  if (existingUser && !force) {
    logger.debug('Demo data already present; skipping auto-seed.');
    return { seeded: false };
  }

  logger.info('Seeding BusinessLens demo dataset for Daraz Pakistan...');

  const sellerHash = await hashPassword(DEMO_CREDENTIALS.sellerPassword);
  const { doc: sellerUser } = await db.upsertOne(
    COLLECTIONS.USERS,
    { email: DEMO_CREDENTIALS.sellerEmail },
    { name: 'Ahmed Raza', passwordHash: sellerHash, role: USER_ROLES.SELLER },
  );

  const adminHash = await hashPassword(DEMO_CREDENTIALS.adminPassword);
  await db.upsertOne(
    COLLECTIONS.USERS,
    { email: DEMO_CREDENTIALS.adminEmail },
    { name: 'Sara Malik', passwordHash: adminHash, role: USER_ROLES.ADMIN },
  );

  const { doc: store } = await db.upsertOne(
    COLLECTIONS.STORES,
    { userId: sellerUser._id, platform: PLATFORM.DARAZ, sellerId: 'PK-SBX-LTH2026' },
    {
      storeName: 'Lahore Tech Hub (Sandbox)',
      connectionStatus: CONNECTION_STATUS.CONNECTED,
      mode: STORE_MODE.SANDBOX_DEMO,
      lastSyncedAt: new Date().toISOString(),
    },
  );

  const sbxTokens = createSandboxTokens('lahore-tech-hub');
  await db.upsertOne(
    COLLECTIONS.PLATFORM_TOKENS,
    { storeId: store._id },
    {
      encryptedAccessToken: encryptSecret(sbxTokens.access_token),
      encryptedRefreshToken: encryptSecret(sbxTokens.refresh_token),
      accessTokenExpiry: new Date(Date.now() + sbxTokens.expires_in * 1000).toISOString(),
      refreshTokenExpiry: new Date(Date.now() + sbxTokens.refresh_expires_in * 1000).toISOString(),
    },
  );

  const { products: storeProducts, orders: storeOrders } = buildSandboxStoreCatalog({
    storeId: store._id,
    userId: sellerUser._id,
  });

  for (const sp of storeProducts) {
    await db.upsertOne(COLLECTIONS.STORE_PRODUCTS, { storeId: store._id, sku: sp.sku }, sp);
  }
  for (const ord of storeOrders) {
    await db.upsertOne(COLLECTIONS.STORE_ORDERS, { storeId: store._id, darazOrderId: ord.darazOrderId }, ord);
  }

  const now = Date.now();
  const dayMs = 86400_000;

  const competitorSeeds = [
    {
      darazSellerId: 'gadget-zone-pk',
      sellerName: 'GadgetZone PK',
      sellerUrl: 'https://www.daraz.pk/shop/gadget-zone-pk/',
      observedProductCount: 148,
      product: {
        darazProductId: '501928371',
        title: 'M10 Pro TWS Wireless Earbuds LED Display Waterproof 5.3',
        productUrl: 'https://www.daraz.pk/products/m10-pro-tws-wireless-earbuds-i501928371.html',
        category: 'Audio',
        variantIdentifier: '234981101',
      },
      buildObs: (daysAgo) => ({
        observedPrice: daysAgo > 14 ? 1599 : daysAgo > 6 ? 1499 : 1549,
        displayedSoldCount: 1000 + Math.round((34 - daysAgo) * 9.5),
        displayedSoldRaw: `${1000 + Math.round((34 - daysAgo) * 9.5)} sold`,
        isSoldCountRounded: false,
        rating: 4.5,
        reviewCount: 280 + Math.round((34 - daysAgo) * 1.4),
        availability: 'In Stock',
      }),
    },
    {
      darazSellerId: 'karachi-electronics',
      sellerName: 'Karachi Electronics Official',
      sellerUrl: 'https://www.daraz.pk/shop/karachi-electronics/',
      observedProductCount: 312,
      product: {
        darazProductId: '509841220',
        title: '65W PD GaN Fast Charger Adapter Type-C Dual Output',
        productUrl: 'https://www.daraz.pk/products/65w-pd-gan-fast-charger-i509841220.html',
        category: 'Chargers',
        variantIdentifier: '882910312',
      },
      buildObs: (daysAgo) => ({
        observedPrice: daysAgo > 10 ? 2799 : 2650,
        displayedSoldCount: 412 + Math.round((34 - daysAgo) * 3.8),
        displayedSoldRaw: `${412 + Math.round((34 - daysAgo) * 3.8)} sold`,
        isSoldCountRounded: false,
        rating: 4.8,
        reviewCount: 96 + Math.round((34 - daysAgo) * 0.6),
        availability: 'In Stock',
      }),
    },
    {
      darazSellerId: 'prime-deals-islamabad',
      sellerName: 'Prime Deals Islamabad',
      sellerUrl: 'https://www.daraz.pk/shop/prime-deals-islamabad/',
      observedProductCount: 84,
      product: {
        darazProductId: '512004889',
        title: 'RGB Aluminum Laptop Cooling Stand Quiet Dual Fan',
        productUrl: 'https://www.daraz.pk/products/rgb-laptop-cooling-stand-i512004889.html',
        category: 'Accessories',
        variantIdentifier: null,
      },
      buildObs: (daysAgo) => {
        const val = daysAgo > 12 ? 1200 : 1300;
        return {
          observedPrice: 2390,
          displayedSoldCount: val,
          displayedSoldRaw: val === 1200 ? '1.2K sold' : '1.3K sold',
          isSoldCountRounded: true,
          rating: 4.3,
          reviewCount: 420 + Math.round((34 - daysAgo) * 0.7),
          availability: 'In Stock',
        };
      },
    },
    {
      darazSellerId: 'smart-life-lahore',
      sellerName: 'SmartLife Lahore',
      sellerUrl: 'https://www.daraz.pk/shop/smart-life-lahore/',
      observedProductCount: 63,
      product: {
        darazProductId: '519442010',
        title: 'Ultra S9 AMOLED Smart Watch Bluetooth Call Waterproof',
        productUrl: 'https://www.daraz.pk/products/ultra-s9-smart-watch-i519442010.html',
        category: 'Wearables',
        variantIdentifier: '198744201',
      },
      onlyDaysAgo: [1],
      buildObs: () => ({
        observedPrice: 3850,
        displayedSoldCount: 245,
        displayedSoldRaw: '245 sold',
        isSoldCountRounded: false,
        rating: 4.6,
        reviewCount: 64,
        availability: 'Limited Stock',
      }),
    },
    {
      darazSellerId: 'gadget-zone-pk',
      sellerName: 'GadgetZone PK',
      sellerUrl: 'https://www.daraz.pk/shop/gadget-zone-pk/',
      observedProductCount: 148,
      product: {
        darazProductId: '520991334',
        title: '100W Braided Nylon USB-C Fast Charging Cable 2 Meter',
        productUrl: 'https://www.daraz.pk/products/100w-braided-usbc-cable-i520991334.html',
        category: 'Chargers',
        variantIdentifier: null,
      },
      buildObs: (daysAgo) => ({
        observedPrice: daysAgo > 18 ? 720 : 699,
        displayedSoldCount: daysAgo === 3 ? null : 610 + Math.round((34 - daysAgo) * 5.2),
        displayedSoldRaw: daysAgo === 3 ? null : `${610 + Math.round((34 - daysAgo) * 5.2)} sold`,
        isSoldCountRounded: false,
        rating: 4.7,
        reviewCount: 155 + Math.round((34 - daysAgo) * 0.8),
        availability: 'In Stock',
      }),
    },
  ];

  const sampleDays = [34, 30, 26, 22, 18, 14, 10, 7, 5, 3, 1, 0];

  for (const seedItem of competitorSeeds) {
    const { doc: sellerDoc } = await db.upsertOne(
      COLLECTIONS.SELLERS,
      { darazSellerId: seedItem.darazSellerId },
      { sellerName: seedItem.sellerName, sellerUrl: seedItem.sellerUrl },
    );

    const sellerObsKey = `seed-seller:${seedItem.darazSellerId}`;
    await db.upsertOne(
      COLLECTIONS.SELLER_OBSERVATIONS,
      { dedupeKey: sellerObsKey },
      {
        sellerId: sellerDoc._id,
        darazSellerId: seedItem.darazSellerId,
        observedProductCount: seedItem.observedProductCount,
        rating: 4.6,
        source: DATA_SOURCES.SEED_PUBLIC_SAMPLE,
        observedByUserId: sellerUser._id,
        observedAt: new Date(now - dayMs).toISOString(),
      },
    );

    const { doc: productDoc } = await db.upsertOne(
      COLLECTIONS.PRODUCTS,
      { darazProductId: seedItem.product.darazProductId },
      {
        ...seedItem.product,
        sellerId: sellerDoc._id,
        darazSellerId: seedItem.darazSellerId,
        sellerName: seedItem.sellerName,
      },
    );

    const daysList = seedItem.onlyDaysAgo || sampleDays;
    for (const dAgo of daysList) {
      const obsDate = new Date(now - dAgo * dayMs).toISOString();
      const data = seedItem.buildObs(dAgo);
      const dedupeKey = `seed:${seedItem.product.darazProductId}:d${dAgo}`;
      await db.upsertOne(
        COLLECTIONS.PRODUCT_OBSERVATIONS,
        { dedupeKey },
        {
          productId: productDoc._id,
          darazProductId: seedItem.product.darazProductId,
          ...data,
          source: DATA_SOURCES.SEED_PUBLIC_SAMPLE,
          observedByUserId: sellerUser._id,
          observedAt: obsDate,
        },
      );
    }

    await persistEstimatesForProduct(productDoc._id, seedItem.product.darazProductId, new Date(now));
  }

  await db.insertOne(COLLECTIONS.SYNC_LOGS, {
    userId: sellerUser._id,
    source: DATA_SOURCES.DARAZ_SANDBOX,
    status: SYNC_STATUS.SUCCESS,
    message: `Initialized demo store with ${storeProducts.length} products, ${storeOrders.length} orders, and ${competitorSeeds.length} tracked competitor listings.`,
    timestamp: new Date(now).toISOString(),
  });

  logger.info('Demo seed completed.');
  return { seeded: true };
}
