import { analyzeCatalogMarket, computeInstantMarketMetrics } from '../shared/market-estimator.js';

const contentEl = document.getElementById('content');
const authBanner = document.getElementById('authBanner');
const syncBtn = document.getElementById('syncBtn');
const sidePanelBtn = document.getElementById('sidePanelBtn');
const optionsBtn = document.getElementById('optionsBtn');
const loginLinkBtn = document.getElementById('loginLinkBtn');

let currentSnapshot = null;
let currentTabId = null;

function esc(val) {
  return String(val ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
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
function renderUnsupported() {
  syncBtn.disabled = true;
  contentEl.innerHTML = `<div class="empty"><strong>Unsupported Page</strong><p style="margin:6px 0 0">Open any Daraz Pakistan (<code>daraz.pk</code>) home, search, category, shop, or product page to run X-Ray research.</p></div>`;
}

function renderCatalogOrSeller(snap) {
  const products = snap.products || [];
  const market = analyzeCatalogMarket(products);
  const s = market.summary;
  const topSeller = market.sellers[0];

  syncBtn.disabled = products.length === 0;
  syncBtn.textContent = `Sync Top ${Math.min(products.length, 25)}`;
  sidePanelBtn.textContent = 'Full X-Ray Panel';

  contentEl.innerHTML = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <span class="badge">${snap.pageType === 'seller' ? 'SELLER X-RAY · PROXY' : 'MARKET X-RAY · PROXY'}</span>
        <span style="font-size:10px;color:#64748b">${s.totalListings} listings</span>
      </div>
      <div class="product-title">${esc(snap.pageTitle || snap.sellerName || 'Daraz Market Research')}</div>
      ${
        s.totalListings === 0
          ? `<div style="font-size:11px;color:#64748b">No product cards detected yet. Scroll slightly to let Daraz load cards, then reopen.</div>`
          : `
      <div class="grid">
        <div class="metric"><div class="metric-label">Total Est. Mo. Rev</div><div class="metric-val metric-est">${fmtCompactPkr(s.totalMonthlyRevenue)}</div></div>
        <div class="metric"><div class="metric-label">Avg. Est. Mo. Rev</div><div class="metric-val metric-est">${fmtCompactPkr(s.avgMonthlyRevenue)}</div></div>
        <div class="metric"><div class="metric-label">Avg. Est. Sales</div><div class="metric-val metric-est">${s.avgMonthlySales != null ? `~${s.avgMonthlySales}/mo` : 'N/A'}</div></div>
        <div class="metric"><div class="metric-label">Avg. Price</div><div class="metric-val">${fmtPkr(s.avgPrice)}</div></div>
        <div class="metric"><div class="metric-label">Sellers / Regions</div><div class="metric-val">${s.uniqueSellers}</div></div>
        <div class="metric"><div class="metric-label">Market Score</div><div class="metric-val" style="color:${s.marketOpportunityScore >= 75 ? '#059669' : '#0284c7'}">${s.marketOpportunityScore != null ? `${s.marketOpportunityScore}/100` : 'N/A'}</div></div>
      </div>
      ${topSeller ? `<div style="font-size:11px;color:#475569">Top Seller Group: <strong>${esc(topSeller.sellerName)}</strong> (${topSeller.listings} items · ${topSeller.marketSharePct}% share)</div>` : ''}
      `
      }
      <div id="syncStatus"></div>
    </div>`;
}

function renderProduct(snap, insights = null) {
  syncBtn.disabled = false;
  syncBtn.textContent = 'Sync Observation';
  sidePanelBtn.textContent = 'Side Panel';
  const e7 = insights?.estimates?.['7d'];
  const e30 = insights?.estimates?.['30d'];
  const proxy = computeInstantMarketMetrics(snap);

  const isDelta = e30?.estimatedUnitsSold != null && !e30?.isProxyEstimate;
  const est7 = e7?.estimatedUnitsSold ?? proxy?.weeklyUnits ?? null;
  const est30 = e30?.estimatedUnitsSold ?? proxy?.monthlyUnits ?? null;
  const rev30 = e30?.estimatedGrossRevenue ?? proxy?.monthlyRevenue ?? null;
  const oppScore = e30?.opportunityScore ?? proxy?.opportunityScore ?? null;
  const modeLabel = isDelta ? 'HISTORICAL DELTA' : est30 != null ? 'PROXY ESTIMATE' : 'PUBLIC DATA';

  contentEl.innerHTML = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <span class="badge">${modeLabel}</span>
        <span style="font-size:10px;color:#64748b">ID: ${esc(snap.darazProductId || '—')}</span>
      </div>
      <div class="product-title">${esc(snap.title || 'Untitled Product')}</div>
      <div style="font-size:11px;color:#475569">Seller: <strong>${esc(snap.sellerName || 'Unavailable')}</strong></div>
      <div class="grid">
        <div class="metric"><div class="metric-label">Price</div><div class="metric-val">${fmtPkr(snap.observedPrice)}</div></div>
        <div class="metric"><div class="metric-label">Displayed Sold</div><div class="metric-val">${esc(snap.displayedSoldCount ?? 'N/A')}</div></div>
        <div class="metric"><div class="metric-label">Est. 7d Units</div><div class="metric-val metric-est">${est7 != null ? `~${est7.toLocaleString('en-PK')}` : 'N/A'}</div></div>
        <div class="metric"><div class="metric-label">Est. 30d Units</div><div class="metric-val metric-est">${est30 != null ? `~${est30.toLocaleString('en-PK')}` : 'N/A'}</div></div>
        <div class="metric"><div class="metric-label">Est. 30d Gross Rev.</div><div class="metric-val metric-est">${rev30 != null ? `~${fmtCompactPkr(rev30)}` : 'N/A'}</div></div>
        <div class="metric"><div class="metric-label">Opportunity Score</div><div class="metric-val" style="color:${oppScore >= 75 ? '#059669' : '#0284c7'}">${oppScore != null ? `${oppScore}/100` : 'N/A'}</div></div>
        <div class="metric"><div class="metric-label">Rating / Reviews</div><div class="metric-val">${snap.rating ?? 'N/A'} ★ (${snap.reviewCount ?? '—'})</div></div>
        <div class="metric"><div class="metric-label">Snapshots</div><div class="metric-val">${insights?.observationCount ?? 0}</div></div>
      </div>
      <div id="syncStatus"></div>
    </div>`;
}

async function init() {
  const status = await chrome.runtime.sendMessage({ type: 'GET_STATUS' }).catch(() => ({}));
  if (!status?.authenticated) authBanner.classList.remove('hidden');
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  currentTabId = tab?.id || null;
  if (!tab?.id || !tab.url?.includes('daraz.pk')) return renderUnsupported();
  try {
    const res = await chrome.tabs.sendMessage(tab.id, { type: 'EXTRACT_CURRENT_PAGE' });
    currentSnapshot = res?.payload || null;
  } catch {
    return renderUnsupported();
  }
  if (!currentSnapshot || currentSnapshot.pageType === 'unsupported') return renderUnsupported();
  if (currentSnapshot.pageType === 'catalog' || currentSnapshot.pageType === 'seller') {
    return renderCatalogOrSeller(currentSnapshot);
  }
  let insights = null;
  if (status?.authenticated && currentSnapshot.darazProductId) {
    const res = await chrome.runtime.sendMessage({ type: 'FETCH_PRODUCT_INSIGHTS', darazProductId: currentSnapshot.darazProductId }).catch(() => null);
    if (res?.ok) insights = res.data;
  }
  renderProduct(currentSnapshot, insights);
}

syncBtn.addEventListener('click', async () => {
  if (!currentSnapshot) return;
  const statusEl = document.getElementById('syncStatus');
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
        chrome.runtime.openOptionsPage();
        return;
      }
      if (statusEl) {
        statusEl.innerHTML = `<div class="status-msg">Synced ${res.saved} new (${res.deduplicated} skipped, ${res.failed} failed).</div>`;
      }
      return;
    }

    const res = await chrome.runtime.sendMessage({ type: 'SYNC_SNAPSHOT', payload: currentSnapshot });
    if (!res?.ok) throw new Error(res?.error || 'Sync failed.');
    if (!res.synced && res.reason === 'not_authenticated') {
      chrome.runtime.openOptionsPage();
      return;
    }
    if (currentSnapshot.pageType === 'product' && res.result?.estimates) {
      renderProduct(currentSnapshot, { estimates: res.result.estimates, observationCount: 'Synced' });
    }
    const afterEl = document.getElementById('syncStatus');
    if (afterEl) {
      afterEl.innerHTML = `<div class="status-msg">${res.result?.deduplicated ? 'Snapshot already logged this hour (deduplicated).' : 'Observation saved to BusinessLens!'}</div>`;
    }
  } catch (err) {
    if (statusEl) statusEl.innerHTML = `<div class="status-msg status-err">${esc(err.message)}</div>`;
  } finally {
    syncBtn.disabled = false;
    syncBtn.textContent =
      currentSnapshot?.pageType === 'catalog' || currentSnapshot?.pageType === 'seller'
        ? `Sync Top ${Math.min((currentSnapshot.products || []).length, 25)}`
        : 'Sync Observation';
  }
});

sidePanelBtn.addEventListener('click', async () => {
  if (currentTabId && chrome.sidePanel?.open) await chrome.sidePanel.open({ tabId: currentTabId }).catch(() => {});
});
optionsBtn.addEventListener('click', () => chrome.runtime.openOptionsPage());
loginLinkBtn.addEventListener('click', () => chrome.runtime.openOptionsPage());
init();
