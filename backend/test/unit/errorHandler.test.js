const { test } = require('node:test');
const assert = require('node:assert/strict');

const ApiError = require('../../utils/ApiError');
const errorHandler = require('../../middleware/errorHandler');

function run(err, req = {}) {
  let status;
  let body;
  const res = {
    status(code) {
      status = code;
      return this;
    },
    json(payload) {
      body = payload;
      return this;
    },
  };
  errorHandler(err, req, res, () => {});
  return { status, body };
}

test('operational errors use the typed response shape', () => {
  const { status, body } = run(
    new ApiError(409, 'Email already used', {
      code: 'EMAIL_IN_USE',
      fieldErrors: { email: 'already used' },
    }),
    { id: 'req-123' },
  );
  assert.equal(status, 409);
  assert.equal(body.code, 'EMAIL_IN_USE');
  assert.equal(body.message, 'Email already used');
  assert.deepEqual(body.fieldErrors, { email: 'already used' });
  assert.equal(body.requestId, 'req-123');
  assert.equal(body.error.message, 'Email already used');
});

test('body-parser JSON errors become INVALID_JSON', () => {
  const err = Object.assign(new SyntaxError('bad json'), {
    statusCode: 400,
    type: 'entity.parse.failed',
  });
  const { status, body } = run(err);
  assert.equal(status, 400);
  assert.equal(body.code, 'INVALID_JSON');
  assert.equal(body.message, 'Invalid JSON body.');
});

test('unexpected errors hide internals and map to 500', () => {
  const { status, body } = run(new Error('db password is secret'), { id: 'r1' });
  assert.equal(status, 500);
  assert.equal(body.code, 'INTERNAL_ERROR');
  assert.equal(body.message, 'Internal server error');
  assert.doesNotMatch(JSON.stringify(body), /password is secret/);
});

test('status codes without explicit codes get sensible defaults', () => {
  const { status, body } = run(new ApiError(401, 'Invalid token'));
  assert.equal(status, 401);
  assert.equal(body.code, 'UNAUTHORIZED');
});
