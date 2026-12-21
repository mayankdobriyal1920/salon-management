// Centralized environment configuration.
// Loads .env once (dotenv never overrides variables that are already set).
require('dotenv').config();

const env = process.env.NODE_ENV || 'development';
const isProduction = env === 'production';

// Fail fast in production: never silently sign tokens with a known secret.
if (isProduction && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be set when NODE_ENV=production');
}
if (isProduction && (!process.env.MAIL_USER || !process.env.MAIL_PASS)) {
  throw new Error('MAIL_USER and MAIL_PASS must be set when NODE_ENV=production');
}

module.exports = {
  env,
  host: process.env.HOST || '0.0.0.0',
  port: parseInt(process.env.PORT, 10) || 4000,
  database: {
    // Point this at your PostgreSQL instance (local, Docker, or Supabase).
    url:
      process.env.DATABASE_URL ||
      'postgresql://postgres:postgres@localhost:5432/salon_management',
  },
  cors: {
    origin: process.env.CORS_ORIGIN || '*',
  },
  jwt: {
    secret:
      process.env.JWT_SECRET ||
      'salondesk-dev-only-secret-change-before-deploy',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    issuer: 'salondesk-api',
    audience: 'salondesk-web',
  },
  mail: {
    host: process.env.MAIL_HOST || 'mail.caworld.org',
    port: parseInt(process.env.MAIL_PORT, 10) || 587,
    user: process.env.MAIL_USER || '',
    pass: process.env.MAIL_PASS || '',
    from: process.env.MAIL_FROM || 'SalonDesk <info@caworld.org>',
    // SMTP debug logs include message contents; off by default in production.
    debug:
      process.env.MAIL_DEBUG === 'true' ||
      (!isProduction && process.env.MAIL_DEBUG !== 'false'),
  },
  otp: {
    expiresInMinutes: parseInt(process.env.OTP_EXPIRES_MINUTES, 10) || 10,
    maxAttempts: parseInt(process.env.OTP_MAX_ATTEMPTS, 10) || 5,
    resendCooldownSeconds:
      parseInt(process.env.OTP_RESEND_COOLDOWN_SECONDS, 10) || 60,
  },
  paddle: {
    // Required only for paid checkouts / webhooks; the rest of the API works
    // without them so local development and tests stay self-contained.
    apiKey: process.env.PADDLE_API_KEY || '',
    webhookSecret: process.env.PADDLE_WEBHOOK_SECRET || '',
    environment:
      process.env.PADDLE_ENVIRONMENT ||
      (isProduction ? 'production' : 'sandbox'),
  },
};
