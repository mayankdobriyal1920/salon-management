// Operational error carrying an HTTP status code and optional structured details.
class ApiError extends Error {
  constructor(statusCode, message, options = {}) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.isOperational = true;
    this.code = options.code;
    this.fieldErrors = options.fieldErrors;
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = ApiError;
