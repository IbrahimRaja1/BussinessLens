import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Store, ShieldCheck, BarChart3, Radar } from 'lucide-react';
import { useAuth } from './AuthContext.jsx';
import { Button } from '../../components/ui/index.jsx';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = () => {
    setEmail('seller@businesslens.pk');
    setPassword('Password123!');
    setError('');
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-slate-50">
      <div className="hidden lg:flex flex-col justify-between bg-navy-900 text-white p-12">
        <div className="flex items-center gap-3">
          <img src="/logo-mark.png" alt="BusinessLens" className="w-11 h-11 rounded-xl object-cover shadow-md ring-1 ring-white/15 shrink-0" />
          <div>
            <p className="text-xl font-bold tracking-tight">BusinessLens</p>
            <p className="text-xs text-slate-400">Daraz Pakistan Seller Analytics</p>
          </div>
        </div>
        <div className="space-y-6 max-w-md">
          <img src="/logo-full.jpg" alt="BusinessLens — Seller Business Intelligence & Analytics" className="w-56 h-56 rounded-2xl object-cover shadow-2xl ring-1 ring-white/10" />
          <div>
            <h1 className="text-3xl font-bold leading-tight">Actual store performance meets transparent competitor intelligence.</h1>
            <p className="mt-3 text-slate-300 text-sm leading-relaxed">
              Connect your authorized Daraz.pk seller account via OAuth and research publicly observable competitor listings using our Manifest V3 Chrome Extension.
            </p>
          </div>
          <div className="space-y-4">
            {[
              { icon: BarChart3, title: 'Personal Store Analytics', desc: 'Orders, sales trends, best-sellers, and inventory status from Daraz Open Platform API.' },
              { icon: Radar, title: 'Competitor Intelligence', desc: 'Historical public observations and 7-day / 30-day estimates with confidence scores.' },
              { icon: ShieldCheck, title: 'Honest Data Separation', desc: 'Actual store records are never mixed with or overwritten by competitor estimates.' },
            ].map(({ icon: Icon, title, desc }) => (
              <div key={title} className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-slate-800 text-brand-500 shrink-0"><Icon className="w-4 h-4" /></div>
                <div>
                  <p className="text-sm font-semibold">{title}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
        <p className="text-xs text-slate-500">Built exclusively for Daraz Pakistan (daraz.pk) · SRS v4.0</p>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-sm p-8">
          <div className="lg:hidden flex items-center gap-2.5 mb-6">
            <img src="/logo-mark.png" alt="BusinessLens" className="w-9 h-9 rounded-lg object-cover shadow-sm" />
            <span className="font-bold text-lg text-slate-900">BusinessLens</span>
          </div>
          <h2 className="text-2xl font-bold text-slate-900">Sign in</h2>
          <p className="mt-1 text-sm text-slate-500">Access your Daraz seller dashboard & competitor research.</p>
          {error && <div className="mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">{error}</div>}
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Email Address</label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@store.pk" className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-slate-700">Password</label>
                <Link to="/forgot-password" className="text-xs font-medium text-brand-600 hover:underline">
                  Forgot password?
                </Link>
              </div>
              <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
            <Button type="submit" disabled={submitting} className="w-full py-2.5">{submitting ? 'Signing in...' : 'Sign in'}</Button>
          </form>
          <div className="mt-5 p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              <p className="font-semibold text-slate-800">Try Demo Seller Account</p>
              <p className="text-slate-500">seller@businesslens.pk</p>
            </div>
            <Button variant="secondary" size="sm" onClick={fillDemo}>Fill Demo</Button>
          </div>
          <p className="mt-6 text-center text-sm text-slate-500">
            New to BusinessLens? <Link to="/register" className="font-semibold text-brand-600 hover:underline">Create an account</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
