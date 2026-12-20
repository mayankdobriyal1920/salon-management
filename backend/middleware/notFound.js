const ApiError = require('../utils/ApiError');

// Catch-all for unmatched routes -> 404.
function notFound(req, _res, next) {
  next(new ApiError(404, `Not found: ${req.method} ${req.originalUrl}`));
}

module.exports = notFound;