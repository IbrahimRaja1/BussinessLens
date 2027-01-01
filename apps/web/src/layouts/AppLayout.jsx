import React from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LayoutDashboard, ShoppingBag, Package, Radar, Settings, LogOut, ShieldCheck, Store, Menu, X } from 'lucide-react';
import { useAuth } from '../features/auth/AuthContext.jsx';

const navItems = [
  { to: '/', label: 'Store Dashboard', icon: LayoutDashboard, group: 'Personal Store' },
  { to: '/orders', label: 'Orders', icon: ShoppingBag, group: 'Personal Store' },
  { to: '/products', label: 'Products & Stock', icon: Package, group: 'Personal Store' },
  { to: '/competitors', label: 'Competitor Intel', icon: Radar, group: 'Market Research' },
  { to: '/settings', label: 'Daraz & Settings', icon: Settings, group: 'System' },
];

export function AppLayout() {
  const { user, stores, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const activeStore = stores.find((s) => s.connectionStatus === 'connected') || stores[0];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const renderSidebar = (onNavigate) => (
    <div className="flex flex-col h-full bg-navy-900 text-slate-200 w-64 shrink-0">
      <div className="px-5 py-5 flex items-center gap-3 border-b border-slate-800">
        <img src="/logo-mark.png" alt="BusinessLens" className="w-9 h-9 rounded-lg object-cover shadow-sm ring-1 ring-white/10 shrink-0" />
        <div>
          <p className="text-base font-bold text-white leading-tight tracking-tight">BusinessLens</p>
          <p className="text-[11px] text-slate-400">Daraz Pakistan Analytics</p>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
        {['Personal Store', 'Market Research', 'System'].map((group) => (
          <div key={group}>
            <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">{group}</p>
            <div className="space-y-0.5">
              {navItems
                .filter((i) => i.group === group)
                .map(({ to, label, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === '/'}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-brand-500/15 text-brand-100 border border-brand-500/30'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white border border-transparent'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{label}</span>
                  </NavLink>
                ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-slate-800 space-y-2">
        <div className="px-3 py-2 rounded-lg bg-slate-800/70">
          <div className="flex items-center gap-2 text-xs">
            <span className={`w-2 h-2 rounded-full ${activeStore?.connectionStatus === 'connected' ? 'bg-emerald-400' : 'bg-slate-500'}`} />
            <span className="font-medium text-slate-200 truncate">{activeStore ? activeStore.storeName : 'No Store Connected'}</span>
          </div>
          {activeStore && (
            <p className="text-[11px] text-slate-400 mt-0.5 ml-4">
              {activeStore.mode === 'sandbox_demo' ? 'Sandbox Demo Mode' : 'Live Daraz OAuth'}
            </p>
          )}
        </div>
        <div className="flex items-center justify-between px-3 py-1.5">
          <div className="min-w-0">
            <p className="text-xs font-medium text-white truncate">{user?.name}</p>
            <p className="text-[11px] text-slate-400 truncate capitalize">{user?.role}</p>
          </div>
          <button onClick={handleLogout} title="Sign out" className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      <aside className="hidden lg:flex fixed inset-y-0 left-0 z-20">{renderSidebar()}</aside>
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
          <div className="relative z-50 flex">
            {renderSidebar(() => setMobileOpen(false))}
            <button onClick={() => setMobileOpen(false)} className="absolute top-3 right-3 p-1.5 text-slate-400 hover:text-white">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-10 h-14 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileOpen(true)} className="lg:hidden p-1.5 rounded-md text-slate-600 hover:bg-slate-100">
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Personal store analytics and competitor estimates are strictly separated.</span>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-medium">Daraz.pk</span>
        </header>
        <main className="flex-1 p-4 lg:p-8 max-w-[1400px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
