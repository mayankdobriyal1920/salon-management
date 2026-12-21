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
// Keep the exact bytes of every JSON body so the Paddle webhook can verify
// its HMAC signature. req.rawBody is only used by that one endpoint.
app.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      req.rawBody = Buffer.from(buf);
    },
  })
);
app.use(express.urlencoded({ extended: true }));
app.use(requestLogger);

// --- Routes ---
app.use('/', routes);

// --- 404 + error handling (order matters: these must be last) ---
app.use(notFound);
app.use(errorHandler);

module.exports = app;