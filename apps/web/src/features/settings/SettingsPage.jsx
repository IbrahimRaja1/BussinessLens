import React from 'react';
import { CheckCircle2, Database, Link2, RefreshCw, Server, ShieldCheck, Trash2, PlugZap } from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatDate } from '../../lib/format.js';
import { Badge, Button, Card, Spinner } from '../../components/ui/index.jsx';
import { useAuth } from '../auth/AuthContext.jsx';

export function SettingsPage() {
  const { user, refreshMe } = useAuth();
  const [stores, setStores] = React.useState([]);
  const [liveOAuthConfigured, setLiveOAuthConfigured] = React.useState(false);
  const [logs, setLogs] = React.useState([]);
  const [sysStatus, setSysStatus] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState(null);
  const [sandboxName, setSandboxName] = React.useState('');

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [storesRes, logsRes, sysRes] = await Promise.all([api.get('/stores'), api.get('/stores/sync-logs'), api.get('/admin/system-status')]);
      setStores(storesRes.stores || []);
      setLiveOAuthConfigured(Boolean(storesRes.liveOAuthConfigured));
      setLogs(logsRes.logs || []);
      setSysStatus(sysRes);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { loadAll(); }, [loadAll]);

  const handleStartOAuth = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await api.get('/stores/daraz/authorize');
      if (res.authorizeUrl) window.location.href = res.authorizeUrl;
      else setMessage({ type: 'info', text: res.message });
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleConnectSandbox = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await api.post('/stores/daraz/connect-sandbox', { storeName: sandboxName });
      setMessage({ type: 'success', text: `Connected "${res.store.storeName}" (${res.productsSynced} products, ${res.ordersSynced} orders synced).` });
      await loadAll();
      await refreshMe();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleSync = async (storeId) => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await api.post(`/stores/${storeId}/sync`);
      setMessage({ type: 'success', text: `Store synced successfully (${res.productsSynced} products, ${res.ordersSynced} orders).` });
      await loadAll();
      await refreshMe();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async (storeId) => {
    if (!window.confirm('Disconnect this Daraz store and revoke its encrypted OAuth tokens?')) return;
    setBusy(true);
    try {
      await api.del(`/stores/${storeId}`);
      setMessage({ type: 'success', text: 'Store disconnected and tokens removed.' });
      await loadAll();
      await refreshMe();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Spinner label="Loading store & system settings..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Daraz Store & System Settings</h1>
        <p className="mt-1 text-sm text-slate-500">Manage your Daraz OAuth store connection, synchronization logs, and platform health.</p>
      </div>

      {message && (
        <div className={`p-3.5 rounded-xl border text-sm ${message.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : message.type === 'error' ? 'bg-rose-50 border-rose-200 text-rose-700' : 'bg-sky-50 border-sky-200 text-sky-800'}`}>
          {message.text}
        </div>
      )}

      <Card className="p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2"><Link2 className="w-5 h-5 text-brand-500" /><h2 className="text-base font-bold text-slate-900">Daraz Pakistan Store Connection</h2></div>
            <p className="mt-1 text-xs text-slate-500 max-w-xl">OAuth access and refresh tokens are encrypted at rest with AES-256-GCM on the backend and are never exposed to the browser or Chrome extension.</p>
          </div>
          <Badge variant={liveOAuthConfigured ? 'actual' : 'info'}>{liveOAuthConfigured ? 'Live Daraz OAuth Ready' : 'Sandbox Demo Mode'}</Badge>
        </div>

        {stores.length > 0 && (
          <div className="space-y-3">
            {stores.map((s) => (
              <div key={s.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl border border-slate-200 bg-slate-50">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-slate-900 text-sm">{s.storeName}</span>
                    <Badge variant={s.connectionStatus === 'connected' ? 'actual' : 'neutral'}>{s.connectionStatus}</Badge>
                    <Badge variant="neutral">{s.mode}</Badge>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">Seller ID: <code className="text-slate-700">{s.sellerId}</code> · Last synced: {formatDate(s.lastSyncedAt, { withTime: true })}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="secondary" size="sm" disabled={busy} onClick={() => handleSync(s.id)}>
                    <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />Sync Now
                  </Button>
                  <Button variant="ghost" size="sm" disabled={busy} onClick={() => handleDisconnect(s.id)}>
                    <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="pt-2">
          <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-emerald-600" />Official Daraz OAuth Flow</h3>
            <p className="text-xs text-slate-600">
              {liveOAuthConfigured
                ? 'Live Daraz ERP credentials detected. Authorize your Daraz Pakistan seller store to sync real products, stock, and orders.'
                : <>Add <code>DARAZ_APP_KEY</code> and <code>DARAZ_APP_SECRET</code> to <code>D:\BusinessLens\.env</code> and restart the API to connect your real Daraz store.</>}
            </p>
            <Button variant={liveOAuthConfigured ? 'primary' : 'dark'} size="sm" onClick={handleStartOAuth} disabled={busy}>
              Connect via Daraz OAuth
            </Button>
          </div>
        </div>
      </Card>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card className="p-6 space-y-4">
          <div className="flex items-center gap-2"><Server className="w-5 h-5 text-slate-700" /><h2 className="text-base font-bold text-slate-900">System Health</h2></div>
          {sysStatus && (
            <div className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500 flex items-center gap-2"><Database className="w-4 h-4" />Database Mode</span>
                <Badge variant={sysStatus.databaseMode === 'mongodb-atlas' ? 'actual' : 'info'}>{sysStatus.databaseMode}</Badge>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Node.js Runtime</span>
                <span className="font-mono text-xs">{sysStatus.nodeVersion}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2">
                {Object.entries(sysStatus.collections || {}).map(([key, count]) => (
                  <div key={key} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                    <p className="text-[10px] uppercase tracking-wide text-slate-400 truncate">{key}</p>
                    <p className="text-base font-bold text-slate-900 tabular-nums">{count}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        <Card className="p-6 space-y-4">
          <div className="flex items-center gap-2"><CheckCircle2 className="w-5 h-5 text-emerald-600" /><h2 className="text-base font-bold text-slate-900">Account Profile</h2></div>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between py-2 border-b border-slate-100"><span className="text-slate-500">Name</span><span className="font-medium text-slate-900">{user?.name}</span></div>
            <div className="flex justify-between py-2 border-b border-slate-100"><span className="text-slate-500">Email</span><span className="font-medium text-slate-900">{user?.email}</span></div>
            <div className="flex justify-between py-2 border-b border-slate-100"><span className="text-slate-500">Role</span><Badge variant="neutral" className="capitalize">{user?.role}</Badge></div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
            <p className="font-semibold text-slate-800">Chrome Extension Setup</p>
            <p>Open <code>chrome://extensions</code> → enable <strong>Developer mode</strong> → <strong>Load unpacked</strong> → select <code>BusinessLens/apps/extension</code>.</p>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-bold text-slate-900">Synchronization Logs</h2>
          <p className="text-xs text-slate-500">Recent Daraz API and Chrome Extension events</p>
        </div>
        <div className="overflow-x-auto max-h-80">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200 sticky top-0">
              <tr>
                <th className="px-5 py-2.5 text-left">Timestamp</th>
                <th className="px-5 py-2.5 text-left">Source</th>
                <th className="px-5 py-2.5 text-left">Status</th>
                <th className="px-5 py-2.5 text-left">Message</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length === 0 ? (
                <tr><td colSpan={4} className="px-5 py-6 text-center text-slate-400">No sync events recorded yet.</td></tr>
              ) : (
                logs.map((log) => (
                  <tr key={log._id}>
                    <td className="px-5 py-2.5 whitespace-nowrap text-slate-500">{formatDate(log.timestamp, { withTime: true })}</td>
                    <td className="px-5 py-2.5 font-mono text-[11px] text-slate-600">{log.source}</td>
                    <td className="px-5 py-2.5"><Badge variant={log.status === 'success' ? 'actual' : log.status === 'failed' ? 'danger' : log.status === 'partial' ? 'estimate' : 'neutral'}>{log.status}</Badge></td>
                    <td className="px-5 py-2.5 text-slate-700">{log.message}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
