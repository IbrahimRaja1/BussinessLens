import React from 'react';
import { Search, ShoppingBag, CheckCircle2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatDate, formatPkr, formatNum, humanizeStatus } from '../../lib/format.js';
import { Badge, Card, EmptyState, Spinner } from '../../components/ui/index.jsx';

const ORDER_BADGE_VARIANT = {
  delivered: 'actual',
  shipped: 'info',
  ready_to_ship: 'purple',
  packed: 'purple',
  pending: 'estimate',
  cancelled: 'danger',
  returned: 'danger',
};

export function OrdersPage() {
  const [status, setStatus] = React.useState('all');
  const [search, setSearch] = React.useState('');
  const [from, setFrom] = React.useState('');
  const [to, setTo] = React.useState('');
  const [data, setData] = React.useState(null);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (status !== 'all') qs.set('status', status);
      if (search.trim()) qs.set('search', search.trim());
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      const res = await api.get(`/analytics/orders?${qs.toString()}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [status, search, from, to]);

  React.useEffect(() => {
    const t = setTimeout(load, 180);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Order Management Analytics</h1>
          <Badge variant="actual"><CheckCircle2 className="w-3 h-3" />Actual Orders</Badge>
        </div>
        <p className="mt-1 text-sm text-slate-500">Filter permitted Daraz store orders by date range, status, SKU, or order ID.</p>
      </div>

      <Card className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search order ID, SKU, product..." className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg" />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="packed">Packed</option>
          <option value="ready_to_ship">Ready to Ship</option>
          <option value="shipped">Shipped</option>
          <option value="delivered">Delivered</option>
          <option value="cancelled">Cancelled</option>
          <option value="returned">Returned</option>
        </select>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
      </Card>

      {data && (
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 font-medium text-slate-700">
            Matching Orders: <strong className="tabular-nums">{formatNum(data.summary.count)}</strong>
          </span>
          <span className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 font-medium text-slate-700">
            Net Order Value: <strong className="tabular-nums text-emerald-700">{formatPkr(data.summary.netOrderValue)}</strong>
          </span>
        </div>
      )}

      <Card className="overflow-hidden">
        {loading ? (
          <Spinner label="Loading orders..." />
        ) : !data?.orders?.length ? (
          <EmptyState icon={ShoppingBag} title="No matching orders found" description="Adjust your status, search, or date filters to view orders." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 text-left font-medium">Order ID</th>
                  <th className="px-5 py-3 text-left font-medium">Product</th>
                  <th className="px-5 py-3 text-left font-medium">Date</th>
                  <th className="px-5 py-3 text-center font-medium">Items</th>
                  <th className="px-5 py-3 text-left font-medium">Status</th>
                  <th className="px-5 py-3 text-right font-medium">Order Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.orders.map((o) => (
                  <tr key={o._id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-mono text-xs font-medium text-slate-800">{o.darazOrderId}</td>
                    <td className="px-5 py-3.5 max-w-xs">
                      <p className="truncate font-medium text-slate-900">{o.primaryProductTitle || 'Unavailable'}</p>
                      <p className="font-mono text-[11px] text-slate-400">{o.primarySku || '—'}</p>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">{formatDate(o.orderedAt, { withTime: true })}</td>
                    <td className="px-5 py-3.5 text-center tabular-nums">{formatNum(o.itemCount)}</td>
                    <td className="px-5 py-3.5"><Badge variant={ORDER_BADGE_VARIANT[o.status] || 'neutral'}>{humanizeStatus(o.status)}</Badge></td>
                    <td className="px-5 py-3.5 text-right font-semibold tabular-nums text-slate-900">{formatPkr(o.orderTotal)}</td>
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
