import mongoose from 'mongoose';
import { COLLECTIONS } from '../collections.js';

const opts = { versionKey: false, minimize: false };

function buildSchemas() {
  const userSchema = new mongoose.Schema(
    {
      name: { type: String, required: true, trim: true },
      email: { type: String, required: true, unique: true, lowercase: true, trim: true },
      passwordHash: { type: String, required: true },
      role: { type: String, enum: ['seller', 'researcher', 'admin'], default: 'seller' },
      createdAt: String,
      updatedAt: String,
    },
    { ...opts, collection: 'users' },
  );

  const storeSchema = new mongoose.Schema(
    {
      userId: { type: String, required: true, index: true },
      platform: { type: String, default: 'Daraz', enum: ['Daraz'] },
      storeName: { type: String, required: true },
      sellerId: { type: String, default: null },
      connectionStatus: { type: String, required: true, default: 'pending' },
      mode: { type: String, default: 'sandbox_demo' },
      lastSyncedAt: { type: String, default: null },
      createdAt: String,
      updatedAt: String,
    },
    { ...opts, collection: 'stores' },
  );
  storeSchema.index({ userId: 1, sellerId: 1 });

  const tokenSchema = new mongoose.Schema(
    {
      storeId: { type: String, required: true, unique: true },
      encryptedAccessToken: { type: String, default: null },
      encryptedRefreshToken: { type: String, default: null },
      accessTokenExpiry: { type: String, default: null },
      refreshTokenExpiry: { type: String, default: null },
      updatedAt: String,
      createdAt: String,
    },
    { ...opts, collection: 'platform_tokens' },
  );

  const storeProductSchema = new mongoose.Schema(
    {
      storeId: { type: String, required: true, index: true },
      userId: { type: String, required: true, index: true },
      darazItemId: { type: String, required: true },
      sku: { type: String, required: true },
      shopSku: { type: String, default: null },
      skuId: { type: String, default: null },
      variantName: { type: String, default: null },
      title: { type: String, required: true },
      category: { type: String, default: null },
      price: { type: Number, default: null },
      costPrice: { type: Number, default: null },
      stockQuantity: { type: Number, default: null },
      unitsSold: { type: Number, default: null },
      revenue: { type: Number, default: null },
      status: { type: String, default: 'active' },
      source: { type: String, default: 'daraz_open_api' },
      imageUrl: { type: String, default: null },
      createdAt: String,
      updatedAt: String,
    },
    { ...opts, collection: 'store_products' },
  );
  storeProductSchema.index({ storeId: 1, sku: 1 }, { unique: true });

  const storeOrderSchema = new mongoose.Schema(
    {
      storeId: { type: String, required: true, index: true },
      userId: { type: String, required: true, index: true },
      darazOrderId: { type: String, required: true },
      orderNumber: { type: String, default: null },
      status: { type: String, required: true, index: true },
      rawStatuses: { type: [String], default: [] },
      itemCount: { type: Number, default: null },
      orderTotal: { type: Number, default: null },
      currency: { type: String, default: 'PKR' },
      primarySku: { type: String, default: null },
      primaryProductTitle: { type: String, default: null },
      orderedAt: { type: String, required: true, index: true },
      source: { type: String, default: 'daraz_open_api' },
      createdAt: String,
      updatedAt: String,
    },
    { ...opts, collection: 'store_orders' },
  );
  storeOrderSchema.index({ storeId: 1, darazOrderId: 1 }, { unique: true });

  const productSchema = new mongoose.Schema(
    {
      darazProductId: { type: String, required: true, unique: true },
      title: { type: String, required: true },
      productUrl: { type: String, required: true },
      sellerId: { type: String, default: null, index: true },
      darazSellerId: { type: String, default: null },
      sellerName: { type: String, default: null },
      variantIdentifier: { type: String, default: null },
      category: { type: String, default: null },
      imageUrl: { type: String, default: null },
      createdAt: String,
      updatedAt: String,
    },
    { ...opts, collection: 'products' },
  );

  const sellerSchema = new mongoose.Schema(
    {
      darazSellerId: { type: String, required: true, unique: true },
      sellerName: { type: String, required: true },
      sellerUrl: { type: String, default: null },
      createdAt: String,
      updatedAt: String,
    },
    { ...opts, collection: 'sellers' },
  );

  const productObservationSchema = new mongoose.Schema(
    {
      productId: { type: String, required: true, index: true },
      darazProductId: { type: String, required: true, index: true },
      observedPrice: { type: Number, default: null },
      displayedSoldCount: { type: Number, default: null },
      displayedSoldRaw: { type: String, default: null },
      isSoldCountRounded: { type: Boolean, default: false },
      rating: { type: Number, default: null },
      reviewCount: { type: Number, default: null },
      availability: { type: String, default: null },
      source: { type: String, required: true },
      observedByUserId: { type: String, default: null },
      observedAt: { type: String, required: true, index: true },
      dedupeKey: { type: String, required: true, unique: true },
      createdAt: String,
      updatedAt: String,
    },
    { ...opts, collection: 'product_observations' },
  );
  productObservationSchema.index({ productId: 1, observedAt: -1 });

  const sellerObservationSchema = new mongoose.Schema(
    {
      sellerId: { type: String, required: true, index: true },
      darazSellerId: { type: String, required: true },
      observedProductCount: { type: Number, default: null },
      rating: { type: Number, default: null },
      source: { type: String, required: true },
      observedByUserId: { type: String, default: null },
      observedAt: { type: String, required: true, index: true },
      dedupeKey: { type: String, required: true, unique: true },
      createdAt: String,
      updatedAt: String,
    },
    { ...opts, collection: 'seller_observations' },
  );

  const salesEstimateSchema = new mongoose.Schema(
    {
      productId: { type: String, required: true, index: true },
      darazProductId: { type: String, required: true },
      period: { type: String, enum: ['7d', '30d'], required: true },
      estimatedUnitsSold: { type: Number, default: null },
      estimatedGrossRevenue: { type: Number, default: null },
      representativePrice: { type: Number, default: null },
      estimationMethod: { type: String, required: true },
      confidenceLevel: { type: String, required: true },
      confidenceScore: { type: Number, default: 0 },
      isRoundedDataUsed: { type: Boolean, default: false },
      dataQualityNotes: { type: [String], default: [] },
      observationStart: { type: String, default: null },
      observationEnd: { type: String, default: null },
      observationCount: { type: Number, default: 0 },
      calculatedAt: { type: String, required: true },
      createdAt: String,
      updatedAt: String,
    },
    { ...opts, collection: 'sales_estimates' },
  );
  salesEstimateSchema.index({ productId: 1, period: 1 }, { unique: true });

  const syncLogSchema = new mongoose.Schema(
    {
      userId: { type: String, default: null, index: true },
      source: { type: String, required: true },
      status: { type: String, required: true },
      message: { type: String, required: true },
      metadata: { type: mongoose.Schema.Types.Mixed, default: null },
      timestamp: { type: String, required: true, index: true },
      createdAt: String,
      updatedAt: String,
    },
    { ...opts, collection: 'sync_logs' },
  );

  const oauthStateSchema = new mongoose.Schema(
    {
      state: { type: String, required: true, unique: true },
      userId: { type: String, required: true },
      expiresAt: { type: String, required: true },
      createdAt: String,
      updatedAt: String,
    },
    { ...opts, collection: 'oauth_states' },
  );

  const passwordResetSchema = new mongoose.Schema(
    {
      userId: { type: String, required: true, index: true },
      tokenHash: { type: String, required: true, unique: true },
      expiresAt: { type: String, required: true },
      used: { type: Boolean, default: false },
      createdAt: String,
      updatedAt: String,
    },
    { ...opts, collection: 'password_resets' },
  );

  return {
    [COLLECTIONS.USERS]: mongoose.models.User || mongoose.model('User', userSchema),
    [COLLECTIONS.STORES]: mongoose.models.Store || mongoose.model('Store', storeSchema),
    [COLLECTIONS.PLATFORM_TOKENS]:
      mongoose.models.PlatformToken || mongoose.model('PlatformToken', tokenSchema),
    [COLLECTIONS.STORE_PRODUCTS]:
      mongoose.models.StoreProduct || mongoose.model('StoreProduct', storeProductSchema),
    [COLLECTIONS.STORE_ORDERS]:
      mongoose.models.StoreOrder || mongoose.model('StoreOrder', storeOrderSchema),
    [COLLECTIONS.PRODUCTS]: mongoose.models.Product || mongoose.model('Product', productSchema),
    [COLLECTIONS.SELLERS]: mongoose.models.Seller || mongoose.model('Seller', sellerSchema),
    [COLLECTIONS.PRODUCT_OBSERVATIONS]:
      mongoose.models.ProductObservation ||
      mongoose.model('ProductObservation', productObservationSchema),
    [COLLECTIONS.SELLER_OBSERVATIONS]:
      mongoose.models.SellerObservation ||
      mongoose.model('SellerObservation', sellerObservationSchema),
    [COLLECTIONS.SALES_ESTIMATES]:
      mongoose.models.SalesEstimate || mongoose.model('SalesEstimate', salesEstimateSchema),
    [COLLECTIONS.SYNC_LOGS]: mongoose.models.SyncLog || mongoose.model('SyncLog', syncLogSchema),
    [COLLECTIONS.OAUTH_STATES]:
      mongoose.models.OAuthState || mongoose.model('OAuthState', oauthStateSchema),
    [COLLECTIONS.PASSWORD_RESETS]:
      mongoose.models.PasswordReset || mongoose.model('PasswordReset', passwordResetSchema),
  };
}

export class MongooseStore {
  constructor(uri) {
    this.uri = uri;
    this.mode = 'mongodb-atlas';
    this.models = null;
  }

  async connect() {
    await mongoose.connect(this.uri, {
      serverSelectionTimeoutMS: 8000,
    });
    this.models = buildSchemas();
  }

  async disconnect() {
    await mongoose.disconnect();
  }

  _model(name) {
    const model = this.models[name];
    if (!model) throw new Error(`Unknown collection: ${name}`);
    return model;
  }

  _normalize(doc) {
    if (!doc) return null;
    const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
    obj._id = String(obj._id);
    return obj;
  }

  async find(collection, filter = {}, { sort = null, limit = 0, skip = 0 } = {}) {
    let q = this._model(collection).find(filter).lean();
    if (sort) q = q.sort(sort);
    if (skip > 0) q = q.skip(skip);
    if (limit > 0) q = q.limit(limit);
    const docs = await q.exec();
    return docs.map((d) => this._normalize(d));
  }

  async findOne(collection, filter = {}, { sort = null } = {}) {
    let q = this._model(collection).findOne(filter).lean();
    if (sort) q = q.sort(sort);
    const doc = await q.exec();
    return this._normalize(doc);
  }

  async findById(collection, id) {
    if (!id || !mongoose.isValidObjectId(id)) return null;
    const doc = await this._model(collection).findById(id).lean().exec();
    return this._normalize(doc);
  }

  async count(collection, filter = {}) {
    return this._model(collection).countDocuments(filter).exec();
  }

  async insertOne(collection, doc) {
    const now = new Date().toISOString();
    const created = await this._model(collection).create({
      ...doc,
      createdAt: doc.createdAt ?? now,
      updatedAt: doc.updatedAt ?? now,
    });
    return this._normalize(created);
  }

  async insertMany(collection, docs) {
    if (!Array.isArray(docs) || docs.length === 0) return [];
    const now = new Date().toISOString();
    const created = await this._model(collection).insertMany(
      docs.map((d) => ({ ...d, createdAt: d.createdAt ?? now, updatedAt: d.updatedAt ?? now })),
      { ordered: false },
    );
    return created.map((d) => this._normalize(d));
  }

  async updateById(collection, id, patch) {
    if (!mongoose.isValidObjectId(id)) return null;
    const updated = await this._model(collection)
      .findByIdAndUpdate(
        id,
        { $set: { ...patch, updatedAt: new Date().toISOString() } },
        { new: true, lean: true },
      )
      .exec();
    return this._normalize(updated);
  }

  async upsertOne(collection, filter, patch) {
    const now = new Date().toISOString();
    const existing = await this._model(collection).findOne(filter).lean().exec();
    if (existing) {
      const updated = await this._model(collection)
        .findByIdAndUpdate(
          existing._id,
          { $set: { ...patch, updatedAt: now } },
          { new: true, lean: true },
        )
        .exec();
      return { doc: this._normalize(updated), created: false };
    }
    const created = await this.insertOne(collection, { ...filter, ...patch });
    return { doc: created, created: true };
  }

  async deleteById(collection, id) {
    if (!mongoose.isValidObjectId(id)) return false;
    const res = await this._model(collection).findByIdAndDelete(id).exec();
    return Boolean(res);
  }

  async deleteMany(collection, filter = {}) {
    const res = await this._model(collection).deleteMany(filter).exec();
    return res.deletedCount || 0;
  }
}
