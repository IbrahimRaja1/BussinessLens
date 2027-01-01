import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load root .env first, then allow apps/api/.env to override
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env'), override: true });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  EXTENSION_ORIGINS: z.string().default('chrome-extension://'),
  MONGODB_URI: z.string().optional().default(''),
  JWT_SECRET: z.string().optional().default(''),
  JWT_EXPIRES_IN: z.string().default('7d'),
  TOKEN_ENCRYPTION_KEY: z.string().optional().default(''),
  DARAZ_REGION_BASE_URL: z.string().default('https://api.daraz.pk/rest'),
  DARAZ_AUTH_URL: z.string().default('https://api.daraz.pk/oauth/authorize'),
  DARAZ_APP_KEY: z.string().optional().default(''),
  DARAZ_APP_SECRET: z.string().optional().default(''),
  DARAZ_REDIRECT_URI: z.string().default('http://localhost:5000/api/v1/stores/daraz/callback'),
  DARAZ_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(10000),
  RESEND_API_KEY: z.string().optional().default(''),
  EMAIL_FROM: z.string().optional().default('BusinessLens <onboarding@resend.dev>'),
  AUTO_SEED_DEMO: z
    .string()
    .optional()
    .default('true')
    .transform((v) => v.toLowerCase() !== 'false' && v !== '0'),
  LOCAL_DB_PATH: z.string().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const raw = parsed.data;

const devFallbackJwtSecret = crypto
  .createHash('sha256')
  .update('businesslens-dev-jwt-secret-local-only')
  .digest('hex');

const devFallbackEncKey = crypto
  .createHash('sha256')
  .update('businesslens-dev-token-encryption-key-local-only')
  .digest('hex');

if (raw.NODE_ENV === 'production') {
  if (!raw.JWT_SECRET || raw.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be set to at least 32 characters in production.');
  }
  if (!/^[a-f0-9]{64}$/i.test(raw.TOKEN_ENCRYPTION_KEY)) {
    throw new Error('TOKEN_ENCRYPTION_KEY must be a 64-char hex string (32 bytes) in production.');
  }
}

export const env = Object.freeze({
  ...raw,
  JWT_SECRET: raw.JWT_SECRET || devFallbackJwtSecret,
  TOKEN_ENCRYPTION_KEY: /^[a-f0-9]{64}$/i.test(raw.TOKEN_ENCRYPTION_KEY)
    ? raw.TOKEN_ENCRYPTION_KEY
    : devFallbackEncKey,
  HAS_LIVE_DARAZ_CREDENTIALS: Boolean(raw.DARAZ_APP_KEY && raw.DARAZ_APP_SECRET),
  USING_DEFAULT_SECRETS: !raw.JWT_SECRET || !/^[a-f0-9]{64}$/i.test(raw.TOKEN_ENCRYPTION_KEY),
  LOCAL_DB_PATH:
    raw.LOCAL_DB_PATH || path.resolve(__dirname, '../../data/businesslens.db.json'),
});
