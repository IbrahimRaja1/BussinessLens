import React from 'react';
import { Link } from 'react-router-dom';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, BarChart, Bar, Cell } from 'recharts';
import { DollarSign, ShoppingBag, TrendingUp, AlertTriangle, RefreshCw, Store, CheckCircle2, Info } from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatPkr, formatNum, formatShortDate, formatDate, humanizeStatus } from '../../lib/format.js';
import { Badge, Button, Card, EmptyState, KpiCard, Spinner } from '../../components/ui/index.jsx';
import { useAuth } from '../auth/AuthContext.jsx';

const STATUS_COLORS = {
  delivered: '#059669',
  shipped: '#0284c7',
  ready_to_ship: '#6366f1',
  packed: '#8b5cf6',
  pending: '#f59e0b',
  cancelled: '#e11d48',
  returned: '#f97316',
};

export function DashboardPage() {
  const { refreshMe } = useAuth();
  const [range, setRange] = React.useState('30d');
  const [data, setData] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [syncing, setSyncing] = React.useState(false);
  const [error, setError] = React.useState('');

  const loadDashboard = React.useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/analytics/dashboard?range=${range}`);
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [range]);

  React.useEffect(() => { loadDashboard(); }, [loadDashboard]);

  const handleSync = async () => {
    if (!data?.store?.id) return;
    setSyncing(true);
    try {
      await api.post(`/stores/${data.store.id}/sync`);
      await loadDashboard();
      await refreshMe();
    } catch (err) {
      setError(err.message);
    } finally {
      setSyncing(false);
    }
  };

  if (loading && !data) return <Spinner label="Loading personal store analytics..." />;
  if (error && !data) return <Card className="p-6 text-rose-700 bg-rose-50 border-rose-200 text-sm">{error}</Card>;
  if (!data?.store) {
    return (
      <Card className="p-8">
        <EmptyState
          icon={Store}
          title="No Daraz Store Connected"
          description="Connect your Daraz Pakistan seller store via OAuth (or launch Sandbox Demo mode) to view actual sales, orders, and inventory analytics."
          action={<Link to="/settings"><Button>Connect Daraz Store</Button></Link>}
        />
      </Card>
    );
  }

  const { kpis, salesTrend, orderStatusBreakdown, bestSellingProducts, store, dataQuality } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Personal Store Dashboard</h1>
            <Badge variant="actual"><CheckCircle2 className="w-3 h-3" />Actual Store Data</Badge>
            {store.mode === 'sandbox_demo' && <Badge variant="info">Sandbox Demo</Badge>}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {store.storeName} · Seller ID: <span className="font-mono text-xs">{store.sellerId}</span> · Last synced {formatDate(store.lastSyncedAt, { withTime: true })}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            {['7d', '30d', '90d', '180d'].map((opt) => (
              <button key={opt} onClick={() => setRange(opt)} className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${range === opt ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'}`}>
                {opt.toUpperCase()}
              </button>
            ))}
          </div>
          <Button variant="secondary" size="sm" onClick={handleSync} disabled={syncing}>
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing...' : 'Sync Store'}
          </Button>
        </div>
      </div>

      {dataQuality?.unavailableInventoryCount > 0 && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-800">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-sky-600" />
          <p><strong>Data availability note:</strong> {dataQuality.unavailableInventoryCount} product(s) have unavailable stock quantities from the API. BusinessLens displays them as <em>Unavailable</em> rather than substituting <code>0</code>.</p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard label={`Total Sales (${range})`} value={formatPkr(kpis.totalSales)} subtext="Excludes cancelled & returned orders" icon={DollarSign} accent="emerald" />
        <KpiCard label={`Total Orders (${range})`} value={formatNum(kpis.totalOrders)} subtext={`${formatNum(kpis.deliveredOrders)} delivered`} icon={ShoppingBag} accent="brand" />
        <KpiCard label="Avg. Order Value" value={formatPkr(kpis.averageOrderValue)} subtext="Per fulfilled/active order" icon={TrendingUp} accent="sky" />
        <KpiCard label="Inventory Alerts" value={formatNum((kpis.lowStockCount || 0) + (kpis.outOfStockCount || 0))} subtext={`${kpis.lowStockCount ?? 0} low · ${kpis.outOfStockCount ?? 0} out · ${kpis.unavailableInventoryCount ?? 0} unavailable`} icon={AlertTriangle} accent="amber" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card className="p-5 xl:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Sales Trend</h2>
              <p className="text-xs text-slate-500">Daily net order value in PKR</p>
            </div>
            <Badge variant="actual">Actual</Badge>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={salesTrend} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f85606" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#f85606" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="date" tickFormatter={formatShortDate} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} minTickGap={24} />
                <YAxis tickFormatter={(v) => `${Math.round(v / 1000)}k`} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} width={45} />
                <Tooltip formatter={(value, name) => (name === 'sales' ? [formatPkr(value), 'Sales'] : [value, 'Orders'])} labelFormatter={(label) => formatDate(label)} contentStyle={{ borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '12px' }} />
                <Area type="monotone" dataKey="sales" stroke="#f85606" strokeWidth={2} fill="url(#salesFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">Order Statuses</h2>
            <p className="text-xs text-slate-500">Breakdown for {range}</p>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={orderStatusBreakdown.map((item) => ({ ...item, label: humanizeStatus(item.status) }))} layout="vertical" margin={{ top: 0, right: 16, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis dataKey="label" type="category" width={88} tick={{ fontSize: 11, fill: '#334155' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '12px' }} />
                <Bar dataKey="count" radius={[0, 6, 6, 0]} barSize={20}>
                  {orderStatusBreakdown.map((entry) => (
                    <Cell key={entry.status} fill={STATUS_COLORS[entry.status] || '#64748b'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Best-Selling Products</h2>
            <p className="text-xs text-slate-500">Ranked by actual store revenue</p>
          </div>
          <Link to="/products" className="text-xs font-semibold text-brand-600 hover:underline">View all products →</Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3 text-left font-medium">Product</th>
                <th className="px-5 py-3 text-left font-medium">SKU</th>
                <th className="px-5 py-3 text-right font-medium">Price</th>
                <th className="px-5 py-3 text-right font-medium">Units Sold</th>
                <th className="px-5 py-3 text-right font-medium">Revenue</th>
                <th className="px-5 py-3 text-right font-medium">Stock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bestSellingProducts.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 font-medium text-slate-900 max-w-xs truncate">{p.title}</td>
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-500">{p.sku}</td>
                  <td className="px-5 py-3.5 text-right tabular-nums">{formatPkr(p.price)}</td>
                  <td className="px-5 py-3.5 text-right tabular-nums">{formatNum(p.unitsSold)}</td>
                  <td className="px-5 py-3.5 text-right font-semibold tabular-nums text-emerald-700">{formatPkr(p.revenue)}</td>
                  <td className="px-5 py-3.5 text-right tabular-nums">
                    {p.stockQuantity === null ? (
                      <span className="text-xs italic text-slate-400">Unavailable</span>
                    ) : p.stockQuantity === 0 ? (
                      <Badge variant="danger">0 (Out)</Badge>
                    ) : p.stockQuantity <= 15 ? (
                      <Badge variant="estimate">{p.stockQuantity} low</Badge>
                    ) : (
                      <span className="text-slate-700">{formatNum(p.stockQuantity)}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
