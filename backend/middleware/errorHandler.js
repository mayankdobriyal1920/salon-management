const DEFAULT_CODES = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  422: 'UNPROCESSABLE_ENTITY',
  429: 'TOO_MANY_REQUESTS',
  500: 'INTERNAL_ERROR',
};

// Normalize errors raised by express/body-parser before shaping the response.
function normalize(err) {
  if (err.type === 'entity.parse.failed') {
    return {
      statusCode: 400,
      code: 'INVALID_JSON',
      message: 'Invalid JSON body.',
      isOperational: true,
    };
  }
  if (err.type === 'entity.too.large') {
    return {
      statusCode: 413,
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Request body is too large.',
      isOperational: true,
    };
  }
  return err;
}

// Central error handler. Must be registered LAST in the middleware chain.
// Typed API error shape: { code, message, fieldErrors, requestId }.
function errorHandler(rawErr, req, res, _next) {
  const err = normalize(rawErr);
  const statusCode = Number.isInteger(err.statusCode) ? err.statusCode : 500;
  // Never leak internal details for unexpected 5xx failures.
  const message =
    statusCode >= 500 && !err.isOperational
      ? 'Internal server error'
      : err.message || 'Internal server error';
  const code = err.code || DEFAULT_CODES[statusCode] || 'ERROR';

  if (statusCode >= 500) {
    console.error('[error]', rawErr);
  }

  res.status(statusCode).json({
    code,
    message,
    fieldErrors: err.fieldErrors,
    requestId: req.id,
    // Backwards-compatible shape for older clients.
    error: { message, code },
  });
}

module.exports = errorHandler;
