import test from 'node:test';
import assert from 'node:assert/strict';
import { encryptSecret, decryptSecret, hashPassword, verifyPassword } from '../src/core/crypto.js';
import { signDarazRequest } from '../src/integrations/daraz/daraz.sign.js';

test('hashes and verifies passwords with scrypt', async () => {
  const hash = await hashPassword('MySecurePass#2026');
  assert.ok(hash.startsWith('scrypt$'));
  assert.equal(await verifyPassword('MySecurePass#2026', hash), true);
  assert.equal(await verifyPassword('WrongPass', hash), false);
});

test('encrypts and decrypts OAuth tokens using AES-256-GCM', () => {
  const key = 'a'.repeat(64);
  const token = 'daraz_access_token_sensitive_value_12345';
  const encrypted = encryptSecret(token, key);
  assert.notEqual(encrypted, token);
  assert.ok(encrypted.startsWith('v1:'));
  assert.equal(decryptSecret(encrypted, key), token);
  assert.throws(() => decryptSecret(encrypted, 'b'.repeat(64)));
});

test('computes deterministic Daraz HMAC-SHA256 signature', () => {
  const sig1 = signDarazRequest({ apiPath: '/orders/get', params: { timestamp: '1700000000', app_key: '12345', sign_method: 'sha256' }, appSecret: 'secret_key' });
  const sig2 = signDarazRequest({ apiPath: '/orders/get', params: { sign_method: 'sha256', app_key: '12345', timestamp: '1700000000' }, appSecret: 'secret_key' });
  assert.equal(sig1, sig2);
  assert.match(sig1, /^[A-F0-9]{64}$/);
});
