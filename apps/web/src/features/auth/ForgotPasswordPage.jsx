import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, MailCheck } from 'lucide-react';
import { api } from '../../lib/api.js';
import { Button } from '../../components/ui/index.jsx';

export function ForgotPasswordPage() {
  const [email, setEmail] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState('');
  const [result, setResult] = React.useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api.post('/auth/forgot-password', { email });
      setResult(res);
    } catch (err) {
      setError(err.message || 'Unable to process request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-sm p-8">
        <div className="flex items-center gap-2.5 mb-6">
          <img src="/logo-mark.png" alt="BusinessLens" className="w-9 h-9 rounded-lg object-cover shadow-sm" />
          <span className="font-bold text-lg text-slate-900">BusinessLens</span>
        </div>

        <h1 className="text-2xl font-bold text-slate-900">Forgot password?</h1>
        <p className="mt-1 text-sm text-slate-500">
          Enter your BusinessLens account email and we'll send you a reset link.
        </p>

        {error && (
          <div className="mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
            {error}
          </div>
        )}

        {result ? (
          <div className="mt-6 space-y-4">
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3 text-sm text-emerald-800">
              <MailCheck className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600" />
              <p>{result.message}</p>
            </div>
            {result.devResetUrl && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                <p className="font-semibold">Local Dev Reset Link:</p>
                <a href={result.devResetUrl} className="text-brand-600 underline break-all">
                  {result.devResetUrl}
                </a>
              </div>
            )}
            <Link to="/login" className="block">
              <Button variant="secondary" className="w-full">Back to Sign in</Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@store.pk"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
            <Button type="submit" disabled={submitting} className="w-full py-2.5">
              {submitting ? 'Sending link...' : 'Send Reset Link'}
            </Button>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-slate-500">
          <Link to="/login" className="inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-brand-600">
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
