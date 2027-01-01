import React from 'react';
import { Package, Search, CheckCircle2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatPkr, formatNum } from '../../lib/format.js';
import { Badge, Card, EmptyState, KpiCard, Spinner } from '../../components/ui/index.jsx';

export function ProductsPage() {
  const [search, setSearch] = React.useState('');
  const [category, setCategory] = React.useState('all');
  const [stockFilter, setStockFilter] = React.useState('all');
  const [data, setData] = React.useState(null);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (category !== 'all') qs.set('category', category);
      if (stockFilter !== 'all') qs.set('stockFilter', stockFilter);
      const res = await api.get(`/analytics/products?${qs.toString()}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [search, category, stockFilter]);

  React.useEffect(() => {
    const t = setTimeout(load, 180);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Product & Inventory Analytics</h1>
          <Badge variant="actual"><CheckCircle2 className="w-3 h-3" />Actual Catalog</Badge>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Monitor SKU performance, units sold, revenue, and stock availability from your Daraz store.
        </p>
      </div>

      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard label="SKUs Matched" value={formatNum(data.summary.productCount)} icon={Package} />
          <KpiCard label="Total Known Units Sold" value={formatNum(data.summary.totalKnownUnits)} accent="brand" />
          <KpiCard label="Total Known Revenue" value={formatPkr(data.summary.totalKnownRevenue)} accent="emerald" />
          <KpiCard label="Unavailable Stock Fields" value={formatNum(data.summary.unavailableStockCount)} subtext="Distinct from 0 (out of stock)" accent="sky" />
        </div>
      )}

      <Card className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search SKU or title..." className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg" />
        </div>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
          <option value="all">All Categories</option>
          {(data?.categories || []).map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={stockFilter} onChange={(e) => setStockFilter(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
          <option value="all">All Stock Levels</option>
          <option value="low">Low Stock (1–15)</option>
          <option value="out">Out of Stock (0)</option>
          <option value="unavailable">Unavailable (API null)</option>
        </select>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <Spinner label="Loading store products..." />
        ) : !data?.products?.length ? (
          <EmptyState icon={Package} title="No products match your filters" description="Try clearing search or stock filters." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 text-left font-medium">Product</th>
                  <th className="px-5 py-3 text-left font-medium whitespace-nowrap">Category</th>
                  <th className="px-5 py-3 text-right font-medium whitespace-nowrap">Price</th>
                  <th className="px-5 py-3 text-right font-medium whitespace-nowrap">Units Sold</th>
                  <th className="px-5 py-3 text-right font-medium whitespace-nowrap">Revenue</th>
                  <th className="px-5 py-3 text-right font-medium whitespace-nowrap">Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.products.map((p) => (
                  <tr key={p._id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 max-w-xs">
                      <p dir="auto" className="font-medium text-slate-900 line-clamp-1">{p.title}</p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                        {p.variantName && <Badge variant="info" className="text-[10px] py-0">{p.variantName}</Badge>}
                        <span className="font-mono text-[11px] text-slate-400">SKU: {p.sku} · ID: {p.darazItemId}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">{p.category || '—'}</td>
                    <td className="px-5 py-3.5 text-right tabular-nums whitespace-nowrap">{formatPkr(p.price)}</td>
                    <td className="px-5 py-3.5 text-right tabular-nums whitespace-nowrap">{formatNum(p.unitsSold)}</td>
                    <td className="px-5 py-3.5 text-right font-semibold tabular-nums text-emerald-700 whitespace-nowrap">{formatPkr(p.revenue)}</td>
                    <td className="px-5 py-3.5 text-right tabular-nums whitespace-nowrap">
                      {p.stockQuantity === null ? (
                        <Badge variant="neutral" className="whitespace-nowrap">Unavailable</Badge>
                      ) : p.stockQuantity === 0 ? (
                        <Badge variant="danger" className="whitespace-nowrap">Out (0)</Badge>
                      ) : p.stockQuantity <= 15 ? (
                        <Badge variant="estimate" className="whitespace-nowrap">{p.stockQuantity} Low</Badge>
                      ) : (
                        <Badge variant="actual" className="whitespace-nowrap">{formatNum(p.stockQuantity)}</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
