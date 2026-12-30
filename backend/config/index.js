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
    from: process.env.MAIL_FROM || 'SalonStudio <info@salonstudio.space>',
    // Resend API key used to send OTP / password-reset email. When set, the
    // mailer uses Resend instead of the SMTP relay above.
    resendApiKey: process.env.RESEND_API_KEY || '',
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
  r2: {
    // Cloudflare R2 object storage (S3-compatible). Credentials are only
    // required for photo uploads; the rest of the API works without them.
    endpoint:
      process.env.R2_ENDPOINT ||
      'https://607a46292cfb73d05f4dafea064b9cb2.r2.cloudflarestorage.com',
    bucket: process.env.R2_BUCKET || 'salonstore',
    // Public bucket URL used to build object URLs returned by the API.
    publicUrl: (
      process.env.R2_PUBLIC_URL ||
      'https://pub-54fe99f92566458186f687ef2526949b.r2.dev'
    ).replace(/\/+$/, ''),
    accessKeyId: process.env.R2_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || '',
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
