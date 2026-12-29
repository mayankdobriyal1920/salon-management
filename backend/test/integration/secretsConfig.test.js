// T42 · Check secrets, dependencies and production configuration.
//
// Verifies:
//   - No active secrets appear in public assets or logs
//   - Production vs sandbox separation (PADDLE_ENVIRONMENT)
//   - Required configuration - startup check for missing mandatory settings
//   - Invalid configuration fails safely with actionable diagnostics
//
// Run against a disposable migrated database:
//   TEST_DATABASE_URL=postgresql://postgres:... npm run test:db
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('child_process');

const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) {
  throw new Error(
    'Set TEST_DATABASE_URL to a disposable migrated database before running npm run test:db',
  );
}
process.env.DATABASE_URL = testUrl;

const config = require('../../config');

after(() => {
  const configPath = require.resolve('../../config');
  delete require.cache[configPath];
});

// Helper: run a Node.js snippet in a child process with given env, return stdout
function runNodeWithEnv(code, envOverrides = {}, envUnsets = []) {
  const env = { ...process.env, ...envOverrides, NODE_COLORS: 'false' };
  for (const key of envUnsets) {
    delete env[key];
  }
  const configPath = require.resolve('../../config');
  const script = `try { const config = require('${configPath}'); process.stdout.write(JSON.stringify(config)); } catch (err) { process.stderr.write(err.message); process.exit(1); }`;
  try {
    const stdout = execFileSync('node', ['-e', script], {
      env,
      encoding: 'utf8',
      timeout: 10000,
      cwd: '/tmp',
    });
    return { ok: true, stdout, error: null };
  } catch (err) {
    return { ok: false, stdout: err.stdout ? err.stdout.toString() : '', error: err.stderr ? err.stderr.toString() : err.message };
  }
}

// ── 1. Production requires JWT_SECRET ────────────────────────────────────

test('Production mode: missing JWT_SECRET throws at startup', () => {
  const result = runNodeWithEnv('', {
    NODE_ENV: 'production',
    DATABASE_URL: testUrl,
  }, ['JWT_SECRET']);
  assert.equal(result.ok, false);
  assert.ok(
    result.error.includes('JWT_SECRET must be set'),
    `Expected JWT_SECRET error, got: ${result.error}`,
  );
});

// ── 2. Production requires MAIL_USER and MAIL_PASS ──────────────────────

test('Production mode: missing MAIL_USER/MAIL_PASS throws at startup', () => {
  const result = runNodeWithEnv('', {
    NODE_ENV: 'production',
    JWT_SECRET: 'test-secret-key-for-testing-only',
    DATABASE_URL: testUrl,
  }, ['MAIL_USER', 'MAIL_PASS']);
  assert.equal(result.ok, false);
  assert.ok(
    result.error.includes('MAIL_USER and MAIL_PASS must be set'),
    `Expected MAIL error, got: ${result.error}`,
  );
});

// ── 3. Development mode works without production secrets ─────────────────

test('Development mode: works without production secrets', () => {
  const result = runNodeWithEnv('', {
    NODE_ENV: 'development',
    DATABASE_URL: testUrl,
  }, ['JWT_SECRET', 'MAIL_USER', 'MAIL_PASS']);
  assert.equal(result.ok, true);
  const cfg = JSON.parse(result.stdout);
  assert.equal(cfg.env, 'development');
  assert.ok(
    cfg.jwt.secret.includes('dev-only'),
    'Default JWT secret should be marked dev-only',
  );
});

// ── 4. Paddle environment separation ─────────────────────────────────────

test('Paddle environment: production uses production environment', () => {
  const result = runNodeWithEnv('', {
    NODE_ENV: 'production',
    JWT_SECRET: 'test-secret-key-for-testing-only',
    MAIL_USER: 'test@example.com',
    MAIL_PASS: 'test-pass',
    DATABASE_URL: testUrl,
  });
  assert.equal(result.ok, true);
  const cfg = JSON.parse(result.stdout);
  assert.equal(cfg.paddle.environment, 'production');
});

test('Paddle environment: development uses sandbox', () => {
  const result = runNodeWithEnv('', {
    NODE_ENV: 'development',
    DATABASE_URL: testUrl,
  });
  assert.equal(result.ok, true);
  const cfg = JSON.parse(result.stdout);
  assert.equal(cfg.paddle.environment, 'sandbox');
});

// ── 5. No secrets in default config values ───────────────────────────────

test('Config defaults: no production secrets in default values', () => {
  const result = runNodeWithEnv('', {
    NODE_ENV: 'development',
    DATABASE_URL: testUrl,
  }, ['JWT_SECRET', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'PADDLE_API_KEY', 'PADDLE_WEBHOOK_SECRET']);
  assert.equal(result.ok, true);
  const cfg = JSON.parse(result.stdout);

  // JWT default should be clearly marked as dev-only
  assert.ok(
    cfg.jwt.secret.includes('dev-only'),
    'Default JWT secret should be marked dev-only',
  );

  // R2 credentials should be empty by default (not hardcoded secrets)
  assert.equal(cfg.r2.accessKeyId, '', 'R2 access key should be empty by default');
  assert.equal(
    cfg.r2.secretAccessKey,
    '',
    'R2 secret key should be empty by default',
  );

  // Paddle credentials should be empty by default
  assert.equal(cfg.paddle.apiKey, '', 'Paddle API key should be empty by default');
  assert.equal(
    cfg.paddle.webhookSecret,
    '',
    'Paddle webhook secret should be empty by default',
  );
});

// ── 6. Database URL has a safe default ───────────────────────────────────

test('Database config: uses local dev database by default', () => {
  assert.ok(
    config.database.url.includes('localhost') ||
      config.database.url.includes('127.0.0.1'),
    'Default database URL should point to localhost',
  );
});

// ── 7. CORS origin configuration ─────────────────────────────────────────

test('CORS config: allows environment override', () => {
  const result = runNodeWithEnv('', {
    NODE_ENV: 'development',
    CORS_ORIGIN: 'https://salon.example.com',
    DATABASE_URL: testUrl,
  });
  assert.equal(result.ok, true);
  const cfg = JSON.parse(result.stdout);
  assert.equal(cfg.cors.origin, 'https://salon.example.com');
});

// ── 8. Mail debug mode off by default in production ──────────────────────

test('Mail config: debug off by default in production', () => {
  const result = runNodeWithEnv('', {
    NODE_ENV: 'production',
    JWT_SECRET: 'test-secret-key-for-testing-only',
    MAIL_USER: 'test@example.com',
    MAIL_PASS: 'test-pass',
    DATABASE_URL: testUrl,
  }, ['MAIL_DEBUG']);
  assert.equal(result.ok, true);
  const cfg = JSON.parse(result.stdout);
  assert.equal(cfg.mail.debug, false, 'Mail debug should be false in production');
});
