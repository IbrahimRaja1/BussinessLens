export class AppError extends Error {
  constructor(statusCode, message, { code = 'APP_ERROR', details = null } = {}) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
  }
}

export const badRequest = (message, details = null, code = 'BAD_REQUEST') =>
  new AppError(400, message, { code, details });

export const unauthorized = (message = 'Authentication required.', code = 'UNAUTHORIZED') =>
  new AppError(401, message, { code });

export const forbidden = (message = 'You do not have permission to access this resource.', code = 'FORBIDDEN') =>
  new AppError(403, message, { code });

export const notFound = (message = 'Resource not found.', code = 'NOT_FOUND') =>
  new AppError(404, message, { code });

export const conflict = (message = 'Resource already exists.', code = 'CONFLICT') =>
  new AppError(409, message, { code });

export function errorHandler(err, req, res, _next) {
  const statusCode = err?.statusCode && Number.isInteger(err.statusCode) ? err.statusCode : 500;
  const isProd = process.env.NODE_ENV === 'production';

  if (statusCode >= 500) {
    console.error('[ERROR]', {
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl,
      message: err?.message,
      stack: err?.stack,
    });
  }

  // Handle malformed JSON bodies cleanly
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body.',
      },
    });
  }

  res.status(statusCode).json({
    success: false,
    error: {
      code: err?.code || (statusCode >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR'),
      message: statusCode >= 500 && isProd ? 'An unexpected server error occurred.' : err?.message || 'Error',
      ...(err?.details ? { details: err.details } : {}),
    },
  });
}

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `Route not found: ${req.method} ${req.originalUrl}`,
    },
  });
}
