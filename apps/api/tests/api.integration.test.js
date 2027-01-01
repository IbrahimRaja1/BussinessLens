import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.NODE_ENV = 'test';

const { initDb, closeDb } = await import('../src/db/index.js');
const { createApp } = await import('../src/app.js');

async function startTestServer() {
  const tmpFile = path.join(os.tmpdir(), `bl-test-${Date.now()}-${Math.random()}.db.json`);
  await initDb({ mongoUri: '', localDbPath: tmpFile, forceNew: true });
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}/api/v1`;
  return {
    base,
    async stop() {
      await new Promise((r) => server.close(r));
      await closeDb();
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    },
  };
}

async function req(base, p, { method = 'GET', body, token } = {}) {
  const headers = { Accept: 'application/json' };
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${base}${p}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, json: await res.json() };
}

test('full auth, sandbox store isolation, observation dedupe, and estimates flow', async () => {
  const srv = await startTestServer();
  try {
    const reg = await req(srv.base, '/auth/register', { method: 'POST', body: { name: 'Test Seller', email: 'test@daraz.pk', password: 'Password123!' } });
    assert.equal(reg.status, 201);
    const token = reg.json.data.token;

    const unauth = await req(srv.base, '/analytics/dashboard');
    assert.equal(unauth.status, 401);

    const conn = await req(srv.base, '/stores/daraz/connect-sandbox', { method: 'POST', token, body: { storeName: 'Test Tech Store' } });
    assert.equal(conn.status, 201);

    const dash = await req(srv.base, '/analytics/dashboard?range=30d', { token });
    assert.equal(dash.status, 200);
    assert.equal(dash.json.data.dataType, 'actual_personal_store');
    assert.ok(dash.json.data.kpis.totalOrders > 0);
    const salesBeforeCompetitor = dash.json.data.kpis.totalSales;

    const badObs = await req(srv.base, '/competitors/observations/product', { method: 'POST', token, body: { productUrl: 'https://amazon.com/item/1', title: 'Invalid Item' } });
    assert.equal(badObs.status, 400);

    const obsPayload = {
      productUrl: 'https://www.daraz.pk/products/wireless-mouse-i999111222.html',
      title: 'Silent Wireless Mouse 2.4GHz',
      sellerName: 'PK Peripherals',
      observedPrice: 'Rs. 1,200',
      displayedSoldCount: '100 sold',
      observedAt: '2026-12-20T10:00:00.000Z',
    };
    const obs1 = await req(srv.base, '/competitors/observations/product', { method: 'POST', token, body: obsPayload });
    assert.equal(obs1.status, 201);
    assert.equal(obs1.json.data.deduplicated, false);

    const obs2 = await req(srv.base, '/competitors/observations/product', { method: 'POST', token, body: { ...obsPayload, observedAt: '2026-12-20T10:30:00.000Z' } });
    assert.equal(obs2.status, 200);
    assert.equal(obs2.json.data.deduplicated, true);

    const obs3 = await req(srv.base, '/competitors/observations/product', { method: 'POST', token, body: { ...obsPayload, observedPrice: 'Rs. 1,200', displayedSoldCount: '150 sold', observedAt: '2026-12-27T10:00:00.000Z' } });
    assert.equal(obs3.status, 201);

    const detail = await req(srv.base, '/competitors/products/999111222', { token });
    assert.equal(detail.status, 200);
    assert.equal(detail.json.data.dataType, 'estimated_competitor_intelligence');
    assert.equal(detail.json.data.observationCount, 2);

    const dashAfter = await req(srv.base, '/analytics/dashboard?range=30d', { token });
    assert.equal(dashAfter.json.data.kpis.totalSales, salesBeforeCompetitor);

    // Forgot -> Reset -> Login with new password flow
    const forgot = await req(srv.base, '/auth/forgot-password', {
      method: 'POST',
      body: { email: 'test@daraz.pk' },
    });
    assert.equal(forgot.status, 200);
    assert.ok(forgot.json.data.devResetUrl);
    const resetToken = new URL(forgot.json.data.devResetUrl).searchParams.get('token');
    assert.ok(resetToken);

    const reset = await req(srv.base, '/auth/reset-password', {
      method: 'POST',
      body: { token: resetToken, password: 'NewPassword456!' },
    });
    assert.equal(reset.status, 200);

    // Old password rejected, new password works, token cannot be reused
    const oldLogin = await req(srv.base, '/auth/login', {
      method: 'POST',
      body: { email: 'test@daraz.pk', password: 'Password123!' },
    });
    assert.equal(oldLogin.status, 401);

    const newLogin = await req(srv.base, '/auth/login', {
      method: 'POST',
      body: { email: 'test@daraz.pk', password: 'NewPassword456!' },
    });
    assert.equal(newLogin.status, 200);

    const reuse = await req(srv.base, '/auth/reset-password', {
      method: 'POST',
      body: { token: resetToken, password: 'AnotherPassword789!' },
    });
    assert.equal(reuse.status, 400);
  } finally {
    await srv.stop();
  }
});
