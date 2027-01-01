import crypto from 'node:crypto';
import { env } from './env.js';

const SCRYPT_KEYLEN = 64;
const SCRYPT_COST = 16384; // N

/**
 * Hash a plaintext password using Node.js built-in crypto.scrypt with a random 16-byte salt.
 * Output format: scrypt$<saltHex>$<hashHex>
 */
export async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = await new Promise((resolve, reject) => {
    crypto.scrypt(
      String(password),
      salt,
      SCRYPT_KEYLEN,
      { N: SCRYPT_COST, r: 8, p: 1 },
      (err, key) => (err ? reject(err) : resolve(key)),
    );
  });
  return `scrypt$${salt}$${derivedKey.toString('hex')}`;
}

export async function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, originalHex] = parts;
  const original = Buffer.from(originalHex, 'hex');
  const derived = await new Promise((resolve, reject) => {
    crypto.scrypt(
      String(password),
      salt,
      original.length,
      { N: SCRYPT_COST, r: 8, p: 1 },
      (err, key) => (err ? reject(err) : resolve(key)),
    );
  });
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

function getKeyBuffer(hexKey = env.TOKEN_ENCRYPTION_KEY) {
  const buf = Buffer.from(hexKey, 'hex');
  if (buf.length !== 32) {
    throw new Error('TOKEN_ENCRYPTION_KEY must be 32 bytes (64 hex chars).');
  }
  return buf;
}

/**
 * AES-256-GCM authenticated encryption for OAuth access/refresh tokens at rest.
 * Output format: v1:<ivHex>:<authTagHex>:<cipherHex>
 */
export function encryptSecret(plaintext, hexKey = env.TOKEN_ENCRYPTION_KEY) {
  if (plaintext === null || plaintext === undefined || plaintext === '') return null;
  const key = getKeyBuffer(hexKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(payload, hexKey = env.TOKEN_ENCRYPTION_KEY) {
  if (!payload || typeof payload !== 'string') return null;
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('Invalid encrypted secret format.');
  }
  const [, ivHex, tagHex, dataHex] = parts;
  const key = getKeyBuffer(hexKey);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function generateObjectId() {
  return crypto.randomBytes(12).toString('hex');
}

export function generateRandomState() {
  return crypto.randomBytes(24).toString('base64url');
}
