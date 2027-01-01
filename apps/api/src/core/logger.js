const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const CURRENT = process.env.NODE_ENV === 'test' ? 'error' : 'info';

function emit(level, message, meta) {
  if (LEVELS[level] < LEVELS[CURRENT]) return;
  const entry = {
    ts: new Date().toISOString(),
    level,
    msg: message,
    ...(meta ? { meta } : {}),
  };
  const line =
    process.env.NODE_ENV === 'production'
      ? JSON.stringify(entry)
      : `[${entry.ts}] ${level.toUpperCase()} ${message}${meta ? ` ${JSON.stringify(meta)}` : ''}`;
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  debug: (msg, meta) => emit('debug', msg, meta),
  info: (msg, meta) => emit('info', msg, meta),
  warn: (msg, meta) => emit('warn', msg, meta),
  error: (msg, meta) => emit('error', msg, meta),
};
