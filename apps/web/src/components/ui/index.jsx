import React from 'react';

export function Card({ className = '', children }) {
  return (
    <div className={`bg-white border border-slate-200 rounded-xl shadow-sm ${className}`}>
      {children}
    </div>
  );
}

export function Badge({ variant = 'neutral', className = '', children }) {
  const styles = {
    neutral: 'bg-slate-100 text-slate-700 border-slate-200',
    actual: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    estimate: 'bg-amber-50 text-amber-800 border-amber-200',
    info: 'bg-sky-50 text-sky-700 border-sky-200',
    danger: 'bg-rose-50 text-rose-700 border-rose-200',
    brand: 'bg-brand-50 text-brand-700 border-brand-100',
    purple: 'bg-violet-50 text-violet-700 border-violet-200',
  };
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full border ${styles[variant] || styles.neutral} ${className}`}>
      {children}
    </span>
  );
}

export function Button({ variant = 'primary', size = 'md', className = '', disabled = false, type = 'button', ...props }) {
  const base = 'inline-flex items-center justify-center gap-2 font-medium rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed';
  const variants = {
    primary: 'bg-brand-500 text-white hover:bg-brand-600 focus:ring-brand-500',
    secondary: 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 focus:ring-slate-400',
    dark: 'bg-slate-900 text-white hover:bg-slate-800 focus:ring-slate-700',
    danger: 'bg-rose-600 text-white hover:bg-rose-700 focus:ring-rose-500',
    ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus:ring-slate-300',
  };
  const sizes = { sm: 'text-xs px-2.5 py-1.5', md: 'text-sm px-4 py-2', lg: 'text-sm px-5 py-2.5' };
  return <button type={type} disabled={disabled} className={`${base} ${variants[variant]} ${sizes[size]} ${className}`} {...props} />;
}

export function KpiCard({ label, value, subtext, icon: Icon, badge, accent = 'slate' }) {
  const accentBg = {
    slate: 'bg-slate-100 text-slate-700',
    emerald: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
    brand: 'bg-brand-50 text-brand-600',
    sky: 'bg-sky-50 text-sky-700',
    rose: 'bg-rose-50 text-rose-700',
  };
  const isUnavailable = value === 'Unavailable' || value === 'N/A';
  return (
    <Card className="p-5 flex flex-col justify-between gap-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
          <p className={`mt-2 text-2xl font-bold tabular-nums tracking-tight ${isUnavailable ? 'text-slate-400 text-lg font-semibold italic' : 'text-slate-900'}`}>
            {value}
          </p>
        </div>
        {Icon && (
          <div className={`p-2.5 rounded-lg shrink-0 ${accentBg[accent] || accentBg.slate}`}>
            <Icon className="w-5 h-5" />
          </div>
        )}
      </div>
      {(subtext || badge) && (
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
          <span>{subtext}</span>
          {badge}
        </div>
      )}
    </Card>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6">
      {Icon && (
        <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mb-3">
          <Icon className="w-6 h-6" />
        </div>
      )}
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {description && <p className="mt-1 text-sm text-slate-500 max-w-md">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Spinner({ label = 'Loading...' }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-12 text-slate-500 text-sm">
      <div className="w-5 h-5 rounded-full border-2 border-slate-300 border-t-brand-500 animate-spin" />
      <span>{label}</span>
    </div>
  );
}

export function ConfidenceBadge({ level, score }) {
  const map = {
    high: { variant: 'actual', label: 'High Confidence' },
    medium: { variant: 'info', label: 'Medium Confidence' },
    low: { variant: 'estimate', label: 'Low Confidence' },
    insufficient: { variant: 'neutral', label: 'Insufficient History' },
  };
  const cfg = map[level] || map.insufficient;
  return (
    <Badge variant={cfg.variant}>
      {cfg.label}
      {typeof score === 'number' && score > 0 ? ` (${score}%)` : ''}
    </Badge>
  );
}
