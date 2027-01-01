export function formatPkr(value, { fallback = 'N/A', decimals = 0 } = {}) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return fallback;
  }
  return `Rs. ${Number(value).toLocaleString('en-PK', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatNumber(value, { fallback = 'N/A' } = {}) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return fallback;
  }
  return Number(value).toLocaleString('en-PK');
}
