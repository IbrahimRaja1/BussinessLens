import React from 'react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { AlertTriangle, ExternalLink, Plus, Radar, Search, Store, Trash2, X } from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatDate, formatNum, formatPkr, formatShortDate } from '../../lib/format.js';
import { Badge, Button, Card, ConfidenceBadge, EmptyState, Spinner } from '../../components/ui/index.jsx';

function AddObservationModal({ onClose, onSaved }) {
  const [form, setForm] = React.useState({
    productUrl: '', title: '', sellerName: '', observedPrice: '', displayedSoldCount: '', rating: '', reviewCount: '', availability: 'In Stock',
  });
  const [error, setError] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.post('/competitors/observations/product', {
        productUrl: form.productUrl.trim(),
        title: form.title.trim(),
        sellerName: form.sellerName.trim() || null,
        observedPrice: form.observedPrice === '' ? null : form.observedPrice,
        displayedSoldCount: form.displayedSoldCount === '' ? null : form.displayedSoldCount,
        rating: form.rating === '' ? null : Number(form.rating),
        reviewCount: form.reviewCount === '' ? null : Number(form.reviewCount),
        availability: form.availability || null,
        source: 'manual_observation',
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-lg w-full overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Record Public Daraz Observation</h2>
            <p className="text-xs text-slate-500">Log a public snapshot from a daraz.pk product page.</p>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">{error}</div>}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Daraz Product URL *</label>
            <input type="url" required value={form.productUrl} onChange={(e) => setForm({ ...form, productUrl: e.target.value })} placeholder="https://www.daraz.pk/products/item-name-i501928371.html" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Product Title *</label>
            <input type="text" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="M10 Pro TWS Wireless Earbuds..." className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Observed Price (PKR)</label>
              <input type="text" value={form.observedPrice} onChange={(e) => setForm({ ...form, observedPrice: e.target.value })} placeholder="Rs. 1,499" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Displayed Sold Count</label>
              <input type="text" value={form.displayedSoldCount} onChange={(e) => setForm({ ...form, displayedSoldCount: e.target.value })} placeholder="1,080 sold or 1.2K sold" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Seller Name</label>
              <input type="text" value={form.sellerName} onChange={(e) => setForm({ ...form, sellerName: e.target.value })} placeholder="GadgetZone PK" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Rating (0–5)</label>
              <input type="number" step="0.1" min="0" max="5" value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })} placeholder="4.5" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reviews</label>
              <input type="number" min="0" value={form.reviewCount} onChange={(e) => setForm({ ...form, reviewCount: e.target.value })} placeholder="290" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Observation'}</Button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ProductDetailModal({ darazProductId, onClose, onDeleted }) {
  const [detail, setDetail] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [deleting, setDeleting] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    api.get(`/competitors/products/${darazProductId}`).then((res) => { if (active) setDetail(res); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [darazProductId]);

  const handleDelete = async () => {
    if (!detail?.product?._id) return;
    if (!window.confirm('Remove this competitor product and its observation history?')) return;
    setDeleting(true);
    try {
      await api.del(`/competitors/products/${detail.product._id}`);
      onDeleted();
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <Badge variant="estimate">ESTIMATED COMPETITOR DATA</Badge>
              <span className="font-mono text-xs text-slate-400">ID: {darazProductId}</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 truncate">{detail?.product?.title || 'Loading product...'}</h2>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700 shrink-0"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {loading || !detail ? (
            <Spinner label="Loading historical observations..." />
          ) : (
            <>
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <p>{detail.disclaimer}</p>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                {['7d', '30d'].map((period) => {
                  const est = detail.estimates?.[period];
                  return (
                    <div key={period} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wide text-slate-700">{period === '7d' ? '7-Day Estimate' : '30-Day Estimate'}</span>
                        <ConfidenceBadge level={est?.confidenceLevel} score={est?.confidenceScore} />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <p className="text-[11px] text-slate-500">Est. Units Sold</p>
                          <p className="text-xl font-bold tabular-nums text-slate-900">
                            {est?.estimatedUnitsSold !== null && est?.estimatedUnitsSold !== undefined ? `~${formatNum(est.estimatedUnitsSold)}` : 'Not Available'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-500">Est. Gross Revenue</p>
                          <p className="text-xl font-bold tabular-nums text-amber-700">
                            {est?.estimatedGrossRevenue !== null && est?.estimatedGrossRevenue !== undefined ? `~${formatPkr(est.estimatedGrossRevenue)}` : 'Not Available'}
                          </p>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-500">Method: <code className="text-slate-700">{est?.estimationMethod || '—'}</code> · Snapshots: {est?.observationCount ?? 0}</p>
                      {est?.dataQualityNotes?.length > 0 && (
                        <ul className="text-[11px] text-amber-800 space-y-0.5 list-disc list-inside">
                          {est.dataQualityNotes.map((n, idx) => <li key={idx}>{n}</li>)}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-2">Historical Public Observations ({detail.observations.length})</h3>
                {detail.observations.length < 2 ? (
                  <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 text-xs text-slate-500">
                    Only {detail.observations.length} snapshot recorded. At least 2 observations over time are required to plot trends and calculate estimates.
                  </div>
                ) : (
                  <div className="h-64 border border-slate-200 rounded-xl p-3">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={detail.observations.map((o) => ({ date: formatShortDate(o.observedAt), soldCount: o.displayedSoldCount, price: o.observedPrice }))}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                        <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#d97706' }} axisLine={false} />
                        <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: '#0284c7' }} axisLine={false} />
                        <Tooltip contentStyle={{ borderRadius: '10px', fontSize: '12px' }} />
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                        <Line yAxisId="left" type="monotone" dataKey="soldCount" name="Displayed Sold Count" stroke="#d97706" strokeWidth={2} connectNulls />
                        <Line yAxisId="right" type="monotone" dataKey="price" name="Observed Price (PKR)" stroke="#0284c7" strokeWidth={2} connectNulls />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2 text-left">Observed At</th>
                      <th className="px-4 py-2 text-right">Price</th>
                      <th className="px-4 py-2 text-right">Displayed Sold</th>
                      <th className="px-4 py-2 text-right">Reviews</th>
                      <th className="px-4 py-2 text-left">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[...detail.observations].reverse().map((o) => (
                      <tr key={o._id}>
                        <td className="px-4 py-2 text-slate-600">{formatDate(o.observedAt, { withTime: true })}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{formatPkr(o.observedPrice)}</td>
                        <td className="px-4 py-2 text-right tabular-nums">
                          {o.displayedSoldCount === null ? <span className="italic text-slate-400">Unavailable</span> : <>{formatNum(o.displayedSoldCount)}{o.isSoldCountRounded && <span className="ml-1 text-[10px] text-amber-700">(rounded)</span>}</>}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums">{formatNum(o.reviewCount)}</td>
                        <td className="px-4 py-2 font-mono text-[10px] text-slate-500">{o.source}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <div>
            {detail?.product?.productUrl && (
              <a href={detail.product.productUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-600 hover:underline">
                Open on Daraz.pk <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={handleDelete} disabled={deleting}><Trash2 className="w-3.5 h-3.5 text-rose-600" /><span className="text-rose-600">Remove</span></Button>
            <Button variant="secondary" size="sm" onClick={onClose}>Close</Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CompetitorsPage() {
  const [tab, setTab] = React.useState('products');
  const [search, setSearch] = React.useState('');
  const [confidence, setConfidence] = React.useState('all');
  const [productsData, setProductsData] = React.useState(null);
  const [sellersData, setSellersData] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [selectedId, setSelectedId] = React.useState(null);
  const [showAdd, setShowAdd] = React.useState(false);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (confidence !== 'all') qs.set('confidence', confidence);
      const [prods, sellers] = await Promise.all([api.get(`/competitors/products?${qs.toString()}`), api.get('/competitors/sellers')]);
      setProductsData(prods);
      setSellersData(sellers);
    } finally {
      setLoading(false);
    }
  }, [search, confidence]);

  React.useEffect(() => {
    const t = setTimeout(loadData, 180);
    return () => clearTimeout(t);
  }, [loadData]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Competitor Intelligence</h1>
            <Badge variant="estimate"><AlertTriangle className="w-3 h-3" />Estimated Public Data</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">Historical public Daraz.pk snapshots collected via the Chrome Extension or manual logs.</p>
        </div>
        <Button onClick={() => setShowAdd(true)}><Plus className="w-4 h-4" />Add Observation</Button>
      </div>

      <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-900 space-y-0.5">
          <p className="font-semibold">Transparency Notice — Estimates Are Not Actual Competitor Earnings or Profit</p>
          <p>Sales and gross revenue figures below are derived strictly from publicly visible historical sold-count deltas and median observed selling prices. Missing or rounded counters (e.g., <code>1.2K sold</code>) reduce confidence automatically.</p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 w-fit">
          <button onClick={() => setTab('products')} className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors ${tab === 'products' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'}`}>
            Tracked Products ({productsData?.products?.length ?? 0})
          </button>
          <button onClick={() => setTab('sellers')} className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors ${tab === 'sellers' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'}`}>
            Observed Sellers ({sellersData?.sellers?.length ?? 0})
          </button>
        </div>
        {tab === 'products' && (
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search product, seller, ID..." className="pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg bg-white w-56" />
            </div>
            <select value={confidence} onChange={(e) => setConfidence(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
              <option value="all">All Confidence</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
              <option value="insufficient">Insufficient</option>
            </select>
          </div>
        )}
      </div>

      {loading ? (
        <Card><Spinner label="Loading competitor observations..." /></Card>
      ) : tab === 'products' ? (
        <Card className="overflow-hidden">
          {!productsData?.products?.length ? (
            <EmptyState icon={Radar} title="No competitor products tracked yet" description="Install the BusinessLens Chrome Extension and browse Daraz.pk, or click Add Observation to log a public product snapshot." action={<Button onClick={() => setShowAdd(true)}>Add Observation</Button>} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-5 py-3 text-left font-medium">Product / Seller</th>
                    <th className="px-5 py-3 text-right font-medium">Obs. Price</th>
                    <th className="px-5 py-3 text-right font-medium">Displayed Sold</th>
                    <th className="px-5 py-3 text-right font-medium">7d Est. Units</th>
                    <th className="px-5 py-3 text-right font-medium">30d Est. Gross Rev.</th>
                    <th className="px-5 py-3 text-left font-medium">Confidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {productsData.products.map((p) => {
                    const obs = p.latestObservation;
                    const e7 = p.estimates?.['7d'];
                    const e30 = p.estimates?.['30d'];
                    return (
                      <tr key={p._id} onClick={() => setSelectedId(p.darazProductId)} className="hover:bg-amber-50/40 cursor-pointer transition-colors">
                        <td className="px-5 py-3.5 max-w-sm">
                          <p className="font-medium text-slate-900 truncate">{p.title}</p>
                          <p className="text-xs text-slate-500 mt-0.5">{p.sellerName || 'Unknown Seller'} · <span className="font-mono text-[11px]">{p.darazProductId}</span> · {p.observationCount} snapshots</p>
                        </td>
                        <td className="px-5 py-3.5 text-right tabular-nums">{formatPkr(obs?.observedPrice)}</td>
                        <td className="px-5 py-3.5 text-right tabular-nums">
                          {obs?.displayedSoldCount === null || obs?.displayedSoldCount === undefined ? (
                            <span className="text-xs italic text-slate-400">Unavailable</span>
                          ) : (
                            <span>{formatNum(obs.displayedSoldCount)}{obs.isSoldCountRounded && <span className="ml-1 text-[10px] text-amber-700 font-medium">(~)</span>}</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right font-semibold tabular-nums text-slate-900">
                          {e7?.estimatedUnitsSold !== null && e7?.estimatedUnitsSold !== undefined ? `~${formatNum(e7.estimatedUnitsSold)}` : <span className="text-xs font-normal italic text-slate-400">Not enough data</span>}
                        </td>
                        <td className="px-5 py-3.5 text-right font-semibold tabular-nums text-amber-700">
                          {e30?.estimatedGrossRevenue !== null && e30?.estimatedGrossRevenue !== undefined ? `~${formatPkr(e30.estimatedGrossRevenue)}` : <span className="text-xs font-normal italic text-slate-400">Not enough data</span>}
                        </td>
                        <td className="px-5 py-3.5"><ConfidenceBadge level={e7?.confidenceLevel} score={e7?.confidenceScore} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {(sellersData?.sellers || []).map((s) => (
            <Card key={s._id} className="p-5 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-amber-50 text-amber-700"><Store className="w-4 h-4" /></div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{s.sellerName}</h3>
                      <p className="font-mono text-[11px] text-slate-400">{s.darazSellerId}</p>
                    </div>
                  </div>
                  <Badge variant="estimate">Public</Badge>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                  <div className="p-2.5 rounded-lg bg-slate-50">
                    <p className="text-slate-500">Tracked Products</p>
                    <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">{s.trackedProductCount}</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50">
                    <p className="text-slate-500">Observed Listings</p>
                    <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">{formatNum(s.latestObservation?.observedProductCount, { fallback: 'N/A' })}</p>
                  </div>
                </div>
              </div>
              {s.sellerUrl && (
                <a href={s.sellerUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline">
                  View Storefront on Daraz.pk <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </Card>
          ))}
        </div>
      )}

      {selectedId && <ProductDetailModal darazProductId={selectedId} onClose={() => setSelectedId(null)} onDeleted={loadData} />}
      {showAdd && <AddObservationModal onClose={() => setShowAdd(false)} onSaved={loadData} />}
    </div>
  );
}
