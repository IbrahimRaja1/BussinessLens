import { analyzeCatalogMarket, computeInstantMarketMetrics } from '../shared/market-estimator.js';

const bodyEl = document.getElementById('spBody');
const refreshBtn = document.getElementById('refreshBtn');
const syncBtn = document.getElementById('syncBtn');
const statusEl = document.getElementById('spStatus');

let currentSnapshot = null;
let currentMarket = null;
let catalogTab = 'products';
let catalogSort = 'estMonthlyRevenue';

function esc(v) { return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function fmtPkr(v) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return 'N/A';
  return `Rs. ${Number(v).toLocaleString('en-PK')}`;
}
function fmtCompactPkr(v) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return 'N/A';
  const n = Number(v);
  if (n >= 1_000_000) return `Rs. ${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `Rs. ${(n / 1_000).toFixed(1)}K`;
  return fmtPkr(n);
}
function showStatus(msg, ok = true) {
  statusEl.textContent = msg;
  statusEl.className = `sp-status ${ok ? 'ok' : 'err'}`;
}
function hideStatus() {
  statusEl.className = 'sp-status hidden';
}
function buildSparkline(values, color = '#d97706') {
  const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (nums.length < 2) return '<p class="muted" style="font-size:11px;margin:4px 0 0">Need 2+ snapshots over time for historical trend chart.</p>';
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const range = max - min || 1;
  const w = 280; const h = 76;
  const pts = nums.map((v, i) => `${((i / (nums.length - 1)) * w).toFixed(1)},${(h - 8 - ((v - min) / range) * (h - 16)).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polyline fill="none" stroke="${color}" stroke-width="2.5" points="${pts}" /></svg>`;
}
function scoreClass(score) {
  if (score >= 75) return 'pill-high';
  if (score >= 55) return 'pill-mid';
  return 'pill-low';
}

function exportCsv(market) {
  const headers = [
    'Product ID',
    'Title',
    'Seller / Region',
    'Price (PKR)',
    'Displayed Sold',
    'Rating',
    'Reviews',
    'Est Monthly Sales',
    'Est Monthly Revenue (PKR)',
    'Opportunity Score',
    'Estimation Method',
    'URL',
  ];
  const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [
    headers.map(cell).join(','),
    ...market.products.map((p) =>
      [
        p.darazProductId,
        p.title,
        p.sellerName,
        p.observedPrice ?? '',
        p.displayedSoldCount ?? '',
        p.rating ?? '',
        p.reviewCount ?? '',
        p.estMonthlyUnits ?? '',
        p.estMonthlyRevenue ?? '',
        p.opportunityScore ?? '',
        p.estMethod,
        p.productUrl,
      ]
        .map(cell)
        .join(','),
    ),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `businesslens-daraz-xray-${Date.now()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderCatalogView(snap, market) {
  const s = market.summary;
  const sortedProducts = [...market.products].sort((a, b) => (b[catalogSort] ?? -1) - (a[catalogSort] ?? -1));

  const listHtml =
    catalogTab === 'products'
      ? sortedProducts
          .map(
            (p) => `
          <div class="list-item">
            <a href="${esc(p.productUrl)}" target="_blank" rel="noreferrer" class="list-title">${esc(p.title)}</a>
            <div class="list-meta">
              <span><strong>${fmtPkr(p.observedPrice)}</strong></span>
              <span class="est">Sales: <strong>${p.estMonthlyUnits != null ? `~${p.estMonthlyUnits}/mo` : 'N/A'}</strong></span>
              <span class="est">Rev: <strong>${p.estMonthlyRevenue != null ? `~${fmtCompactPkr(p.estMonthlyRevenue)}` : 'N/A'}</strong></span>
            </div>
            <div class="list-meta">
              <span>${esc(p.sellerName || 'Daraz Seller')}</span>
              <span>Sold: ${esc(p.displayedSoldCount ?? '—')}</span>
              <span>${p.rating != null ? `${p.rating}★` : '—'} (${p.reviewCount ?? 0})</span>
              ${p.opportunityScore != null ? `<span class="pill ${scoreClass(p.opportunityScore)}">${p.opportunityScore}/100</span>` : ''}
            </div>
          </div>`,
          )
          .join('')
      : market.sellers
          .map(
            (sl) => `
          <div class="list-item">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
              <strong style="font-size:12px">${esc(sl.sellerName)}</strong>
              <span class="pill pill-mid">${sl.marketSharePct}% share</span>
            </div>
            <div class="list-meta">
              <span><strong>${sl.listings}</strong> listing(s)</span>
              <span>Avg Price: <strong>${fmtPkr(sl.avgPrice)}</strong></span>
              <span class="est">Sales: <strong>~${sl.totalMonthlySales.toLocaleString('en-PK')}/mo</strong></span>
              <span class="est">Rev: <strong>~${fmtCompactPkr(sl.totalMonthlyRevenue)}/mo</strong></span>
            </div>
            <div class="list-meta">
              <span>Avg Rev/Item: ${fmtCompactPkr(sl.avgMonthlyRevenue)}</span>
              <span>Reviews: ${sl.totalReviews.toLocaleString('en-PK')}</span>
              ${sl.avgRating != null ? `<span>Avg Rating: ${sl.avgRating}★</span>` : ''}
            </div>
            <div class="bar-wrap"><div class="bar-fill" style="width:${Math.min(100, Math.max(2, sl.marketSharePct))}%"></div></div>
          </div>`,
          )
          .join('');

  bodyEl.innerHTML = `
    <div class="card">
      <span class="badge">${snap.pageType === 'seller' ? 'SELLER STOREFRONT X-RAY' : 'BUSINESSLENS MARKET X-RAY'}</span>
      <div class="title">${esc(snap.pageTitle || snap.sellerName || 'Daraz.pk Market Research')}</div>
      <div class="kpi-grid">
        <div class="kpi-box"><div class="kpi-label">Listings Found</div><div class="kpi-val">${s.totalListings} (${s.listingsWithEstimates} est.)</div></div>
        <div class="kpi-box"><div class="kpi-label">Sellers / Regions</div><div class="kpi-val">${s.uniqueSellers}</div></div>
        <div class="kpi-box"><div class="kpi-label">Total Est. Mo. Rev</div><div class="kpi-val est">${fmtCompactPkr(s.totalMonthlyRevenue)}</div></div>
        <div class="kpi-box"><div class="kpi-label">Avg. Est. Mo. Rev</div><div class="kpi-val est">${fmtCompactPkr(s.avgMonthlyRevenue)}</div></div>
        <div class="kpi-box"><div class="kpi-label">Total Est. Sales</div><div class="kpi-val est">~${s.totalMonthlySales.toLocaleString('en-PK')}/mo</div></div>
        <div class="kpi-box"><div class="kpi-label">Avg. Est. Sales</div><div class="kpi-val est">${s.avgMonthlySales != null ? `~${s.avgMonthlySales}/mo` : 'N/A'}</div></div>
        <div class="kpi-box"><div class="kpi-label">Avg. Price</div><div class="kpi-val">${fmtPkr(s.avgPrice)}</div></div>
        <div class="kpi-box"><div class="kpi-label">Market Score</div><div class="kpi-val" style="color:${s.marketOpportunityScore >= 75 ? '#059669' : '#0284c7'}">${s.marketOpportunityScore != null ? `${s.marketOpportunityScore}/100` : 'N/A'}</div></div>
      </div>
      <div class="row" style="margin-top:6px"><span class="muted">Price Range</span><span class="val">${s.minPrice != null ? `${fmtPkr(s.minPrice)} – ${fmtPkr(s.maxPrice)}` : 'N/A'}</span></div>
      <div class="row"><span class="muted">Avg. Rating / Reviews</span><span class="val">${s.avgRating ?? 'N/A'} ★ / ${s.avgReviews ?? 'N/A'} avg</span></div>
      <div class="hint">Proxy estimates modeled from publicly visible sold counts, reviews, and prices across all ${s.totalListings} visible cards. Scroll down on Daraz and click <strong>Refresh</strong> to load more products.</div>
    </div>

    <div class="card">
      <div class="tabs">
        <button id="tabProducts" class="tab-btn ${catalogTab === 'products' ? 'active' : ''}">Products (${market.products.length})</button>
        <button id="tabSellers" class="tab-btn ${catalogTab === 'sellers' ? 'active' : ''}">Sellers (${market.sellers.length})</button>
      </div>
      <div class="toolbar">
        ${
          catalogTab === 'products'
            ? `<select id="sortSelect">
                <option value="estMonthlyRevenue" ${catalogSort === 'estMonthlyRevenue' ? 'selected' : ''}>Sort: Est. Revenue</option>
                <option value="estMonthlyUnits" ${catalogSort === 'estMonthlyUnits' ? 'selected' : ''}>Sort: Est. Sales</option>
                <option value="observedPrice" ${catalogSort === 'observedPrice' ? 'selected' : ''}>Sort: Price</option>
                <option value="reviewCount" ${catalogSort === 'reviewCount' ? 'selected' : ''}>Sort: Reviews</option>
                <option value="opportunityScore" ${catalogSort === 'opportunityScore' ? 'selected' : ''}>Sort: Opp. Score</option>
              </select>`
            : `<span class="muted" style="flex:1;font-size:11px">Grouped by visible seller / region</span>`
        }
        <button id="exportCsvBtn" class="btn-xs">Export CSV</button>
      </div>
      <div>${listHtml || '<div class="muted" style="font-size:11px;text-align:center;padding:12px">No products detected. Scroll down slightly and click Refresh.</div>'}</div>
    </div>`;

  document.getElementById('tabProducts').addEventListener('click', () => {
    catalogTab = 'products';
    renderCatalogView(snap, market);
  });
  document.getElementById('tabSellers').addEventListener('click', () => {
    catalogTab = 'sellers';
    renderCatalogView(snap, market);
  });
  const sortEl = document.getElementById('sortSelect');
  if (sortEl) {
    sortEl.addEventListener('change', (e) => {
      catalogSort = e.target.value;
      renderCatalogView(snap, market);
    });
  }
  document.getElementById('exportCsvBtn').addEventListener('click', () => exportCsv(market));
}

async function renderSingleProduct(snap) {
  const insightsRes = await chrome.runtime
    .sendMessage({ type: 'FETCH_PRODUCT_INSIGHTS', darazProductId: snap.darazProductId })
    .catch(() => null);
  const insights = insightsRes?.ok ? insightsRes.data : null;
  const obs = insights?.observations || [];
  const e7 = insights?.estimates?.['7d'];
  const e30 = insights?.estimates?.['30d'];
  const proxy = computeInstantMarketMetrics(snap);

  const isDelta = e30?.estimatedUnitsSold != null && !e30?.isProxyEstimate;
  const est7 = e7?.estimatedUnitsSold ?? proxy?.weeklyUnits ?? null;
  const est30 = e30?.estimatedUnitsSold ?? proxy?.monthlyUnits ?? null;
  const estDaily = e30?.estimatedDailyUnits ?? proxy?.dailyUnits ?? null;
  const rev30 = e30?.estimatedGrossRevenue ?? proxy?.monthlyRevenue ?? null;
  const rev7 = e7?.estimatedGrossRevenue ?? proxy?.weeklyRevenue ?? null;
  const lifetime = proxy?.lifetimeUnits ?? null;
  const oppScore = e30?.opportunityScore ?? proxy?.opportunityScore ?? null;
  const oppLabel = e30?.opportunityLabel ?? proxy?.opportunityLabel ?? null;

  const methodBadge = isDelta ? 'HISTORICAL DELTA ESTIMATE' : est30 != null ? 'ESTIMATED PUBLIC INTELLIGENCE' : 'PUBLIC LISTING DATA';
  const explanation = isDelta
    ? (e30?.dataQualityNotes || []).join(' ') || 'Derived from real historical sold-count changes across your saved snapshots.'
    : proxy?.note || 'No displayed sold count or reviews found on this page to compute a proxy estimate yet.';

  bodyEl.innerHTML = `
    <div class="card">
      <span class="badge">${methodBadge}</span>
      <div class="title">${esc(snap.title)}</div>
      <div class="row"><span class="muted">Product ID</span><span class="val" style="font-family:monospace;font-size:11px">${esc(snap.darazProductId ?? 'N/A')}</span></div>
      <div class="row"><span class="muted">Observed Price</span><span class="val">${fmtPkr(snap.observedPrice)}</span></div>
      <div class="row"><span class="muted">Displayed Sold</span><span class="val">${esc(snap.displayedSoldCount ?? 'Not shown')}</span></div>
      <div class="row"><span class="muted">Rating / Reviews</span><span class="val">${snap.rating ?? 'N/A'} ★ (${snap.reviewCount ?? '0'})</span></div>
      <div class="row"><span class="muted">Seller</span><span class="val">${esc(snap.sellerName ?? 'Unavailable')}</span></div>
      <div class="row"><span class="muted">Availability</span><span class="val">${esc(snap.availability ?? 'N/A')}</span></div>
      <div class="row"><span class="muted">Snapshots Logged</span><span class="val">${obs.length}</span></div>
    </div>
    <div class="card">
      <div style="font-weight:700;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center">
        <span>Estimated Sales & Revenue</span>
        ${oppScore != null ? `<span class="pill ${scoreClass(oppScore)}">${oppScore}/100 · ${esc(oppLabel)}</span>` : ''}
      </div>
      <div class="kpi-grid">
        <div class="kpi-box"><div class="kpi-label">Est. Monthly Units</div><div class="kpi-val est">${est30 != null ? `~${est30.toLocaleString('en-PK')}` : 'N/A'}</div></div>
        <div class="kpi-box"><div class="kpi-label">Est. Monthly Rev.</div><div class="kpi-val est">${rev30 != null ? `~${fmtPkr(rev30)}` : 'N/A'}</div></div>
        <div class="kpi-box"><div class="kpi-label">Est. Weekly Units</div><div class="kpi-val est">${est7 != null ? `~${est7.toLocaleString('en-PK')}` : 'N/A'}</div></div>
        <div class="kpi-box"><div class="kpi-label">Est. Daily Velocity</div><div class="kpi-val">${estDaily != null ? `~${estDaily}/day` : 'N/A'}</div></div>
        <div class="kpi-box"><div class="kpi-label">Est. Weekly Rev.</div><div class="kpi-val">${rev7 != null ? `~${fmtPkr(rev7)}` : 'N/A'}</div></div>
        <div class="kpi-box"><div class="kpi-label">Est. Lifetime Sold</div><div class="kpi-val">${lifetime != null ? `~${lifetime.toLocaleString('en-PK')}` : 'N/A'}</div></div>
      </div>
      <div class="hint">${esc(explanation)}</div>
    </div>
    <div class="card"><div style="font-weight:700;margin-bottom:6px">Displayed Sold-Count Trend</div>${buildSparkline(obs.map((o) => o.displayedSoldCount), '#d97706')}</div>
    <div class="card"><div style="font-weight:700;margin-bottom:6px">Historical Price Trend (PKR)</div>${buildSparkline(obs.map((o) => o.observedPrice), '#0284c7')}</div>`;
}

async function loadPanel() {
  hideStatus();
  currentSnapshot = null;
  currentMarket = null;
  syncBtn.disabled = true;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url?.includes('daraz.pk')) {
    bodyEl.innerHTML = `<div class="card">Open any <strong>daraz.pk</strong> home, search, category, shop, or product page to launch X-Ray market research.</div>`;
    return;
  }
  let snap = null;
  try {
    const res = await chrome.tabs.sendMessage(tab.id, { type: 'EXTRACT_CURRENT_PAGE' });
    snap = res?.payload || null;
  } catch {
    bodyEl.innerHTML = `<div class="card">Reload the Daraz tab (F5) so BusinessLens can inspect public listings.</div>`;
    return;
  }
  if (!snap || snap.pageType === 'unsupported') {
    bodyEl.innerHTML = `<div class="card">This Daraz page is not supported for product research (e.g., checkout/account page).</div>`;
    return;
  }

  currentSnapshot = snap;
  syncBtn.disabled = false;

  if (snap.pageType === 'catalog' || snap.pageType === 'seller') {
    currentMarket = analyzeCatalogMarket(snap.products || []);
    syncBtn.textContent = `Sync (${Math.min((snap.products || []).length, 25)})`;
    syncBtn.disabled = (snap.products || []).length === 0;
    renderCatalogView(snap, currentMarket);
    return;
  }

  syncBtn.textContent = 'Sync';
  await renderSingleProduct(snap);
}

syncBtn.addEventListener('click', async () => {
  if (!currentSnapshot) return;
  syncBtn.disabled = true;
  syncBtn.textContent = 'Syncing...';
  try {
    if (currentSnapshot.pageType === 'catalog' || currentSnapshot.pageType === 'seller') {
      const res = await chrome.runtime.sendMessage({
        type: 'SYNC_CATALOG_BATCH',
        products: currentSnapshot.products || [],
      });
      if (!res?.ok) throw new Error(res?.error || 'Batch sync failed.');
      if (!res.synced && res.reason === 'not_authenticated') {
        showStatus('Sign in via extension Settings first to sync.', false);
        return;
      }
      showStatus(`Saved ${res.saved} new observations (${res.deduplicated} skipped, ${res.failed} failed).`, true);
      return;
    }

    const res = await chrome.runtime.sendMessage({ type: 'SYNC_SNAPSHOT', payload: currentSnapshot });
    if (!res?.ok) throw new Error(res?.error || 'Sync failed.');
    if (!res.synced && res.reason === 'not_authenticated') {
      showStatus('Sign in via extension Settings first to sync.', false);
      return;
    }
    await loadPanel();
    showStatus(
      res.result?.deduplicated
        ? 'Snapshot already recorded this hour (deduplicated).'
        : 'Snapshot saved to BusinessLens!',
      true,
    );
  } catch (err) {
    showStatus(err.message, false);
  } finally {
    syncBtn.disabled = !currentSnapshot;
    syncBtn.textContent =
      currentSnapshot?.pageType === 'catalog' || currentSnapshot?.pageType === 'seller'
        ? `Sync (${Math.min((currentSnapshot.products || []).length, 25)})`
        : 'Sync';
  }
});

refreshBtn.addEventListener('click', loadPanel);
loadPanel();
