const express = require('express');
const cors = require('cors');

const config = require('./config');
const routes = require('./routes');
const requestLogger = require('./middleware/requestLogger');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');

const app = express();

// --- Global middleware ---
app.use(cors({ origin: config.cors.origin }));
// Authenticated API responses must never be cached. The browser was storing
// them (Express sends an ETag by default) and revalidating with 304s, so after
// a logout/login it could serve a stale or empty body and leave pages blank.
// no-store forces a fresh fetch on every call; it also disables ETag reuse.
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});
// Body parsers must skip multipart/form-data requests so multer (image upload)
// can parse the body itself. Express 5 body-parser reads the stream eagerly,
// which would leave nothing for multer to consume on file-upload routes.
function skipMultipart(handler) {
  return (req, res, next) => {
    const ct = req.headers['content-type'] || '';
    if (ct.startsWith('multipart/')) return next();
    handler(req, res, next);
  };
}

// Keep the exact bytes of every JSON body so the Paddle webhook can verify
// its HMAC signature. req.rawBody is only used by that one endpoint.
app.use(
  skipMultipart(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        req.rawBody = Buffer.from(buf);
      },
    })
  )
);
app.use(skipMultipart(express.urlencoded({ extended: true })));
app.use(requestLogger);

// --- Routes ---
app.use('/', routes);

// --- 404 + error handling (order matters: these must be last) ---
app.use(notFound);
app.use(errorHandler);

module.exports = app;