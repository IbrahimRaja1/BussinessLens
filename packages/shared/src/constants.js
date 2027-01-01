export const PLATFORM = Object.freeze({
  DARAZ: 'Daraz',
  MARKETPLACE: 'Daraz Pakistan (daraz.pk)',
});

export const USER_ROLES = Object.freeze({
  SELLER: 'seller',
  RESEARCHER: 'researcher',
  ADMIN: 'admin',
});

export const CONNECTION_STATUS = Object.freeze({
  CONNECTED: 'connected',
  DISCONNECTED: 'disconnected',
  EXPIRED: 'expired',
  ERROR: 'error',
  PENDING: 'pending',
});

export const STORE_MODE = Object.freeze({
  LIVE_OAUTH: 'live_oauth',
  SANDBOX_DEMO: 'sandbox_demo',
});

export const ORDER_STATUSES = Object.freeze([
  'pending',
  'packed',
  'ready_to_ship',
  'shipped',
  'delivered',
  'cancelled',
  'returned',
  'failed_delivery',
]);

export const DATA_SOURCES = Object.freeze({
  DARAZ_OPEN_API: 'daraz_open_api',
  DARAZ_SANDBOX: 'daraz_sandbox',
  CHROME_EXTENSION: 'chrome_extension',
  MANUAL_OBSERVATION: 'manual_observation',
  SEED_PUBLIC_SAMPLE: 'seed_public_sample',
});

export const ESTIMATE_PERIODS = Object.freeze({
  SEVEN_DAYS: '7d',
  THIRTY_DAYS: '30d',
});

export const CONFIDENCE_LEVELS = Object.freeze({
  HIGH: 'high',
  MEDIUM: 'medium',
  LOW: 'low',
  INSUFFICIENT: 'insufficient',
});

export const SYNC_STATUS = Object.freeze({
  SUCCESS: 'success',
  PARTIAL: 'partial',
  FAILED: 'failed',
  SKIPPED: 'skipped',
});

export const DATA_DISCLAIMER = Object.freeze({
  COMPETITOR_ESTIMATE:
    'Estimated figure derived from publicly observable historical snapshots. Not actual competitor earnings, orders, or profit.',
  GROSS_REVENUE_NOTE:
    'Estimated Gross Revenue = Estimated Units Sold x Representative Observed Selling Price (before discounts, returns, fees, or cost of goods).',
});
