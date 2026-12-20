const { randomUUID } = require('crypto');

// Minimal request logger with a request id echoed in API error responses.
function requestLogger(req, res, next) {
  const start = Date.now();
  req.id = req.get('x-request-id') || randomUUID();
  res.setHeader('X-Request-Id', req.id);
  res.on('finish', () => {
    const ms = Date.now() - start;
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} - ${ms}ms`);
  });
  next();
}

module.exports = requestLogger;
