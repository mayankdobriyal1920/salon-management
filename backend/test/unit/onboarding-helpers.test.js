const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  parseDisplayTime,
  parseBusinessTime,
  normalizeCurrency,
  normalizeDays,
  normalizeServices,
} = require('../../utils/onboardingValidation');

test('parseDisplayTime converts 12-hour values to 24-hour strings', () => {
  assert.equal(parseDisplayTime('10:00 AM'), '10:00');
  assert.equal(parseDisplayTime('12:00 PM'), '12:00');
  assert.equal(parseDisplayTime('12:00 AM'), '00:00');
  assert.equal(parseDisplayTime('09:00 pm'), '21:00');
  assert.equal(parseDisplayTime('13:00 PM'), null);
  assert.equal(parseDisplayTime('10:60 AM'), null);
  assert.equal(parseDisplayTime(''), null);
});

test('parseBusinessTime only accepts HH:MM', () => {
  assert.equal(parseBusinessTime('21:00'), '21:00');
  assert.equal(parseBusinessTime('00:05'), '00:05');
  assert.equal(parseBusinessTime('24:00'), null);
  assert.equal(parseBusinessTime('9:00'), null);
  assert.equal(parseBusinessTime('21:60'), null);
});

test('normalizeCurrency maps UI labels to ISO codes', () => {
  assert.equal(normalizeCurrency('INR (₹)'), 'INR');
  assert.equal(normalizeCurrency('USD ($)'), 'USD');
  assert.equal(normalizeCurrency('EUR (€)'), 'EUR');
  assert.equal(normalizeCurrency('BTC'), null);
});

test('normalizeDays returns weekday order and removes duplicates', () => {
  assert.deepEqual(normalizeDays(['Fri', 'Mon', 'Fri']), ['Mon', 'Fri']);
  assert.equal(normalizeDays([]), null);
  assert.equal(normalizeDays(['Mon', 'Holiday']), null);
  assert.equal(normalizeDays('Mon'), null);
});

test('normalizeServices deduplicates case-insensitively', () => {
  assert.deepEqual(
    normalizeServices([' Haircut ', 'haircut', 'Beard Trim']),
    [{ name: 'Haircut', price: 0 }, { name: 'Beard Trim', price: 0 }],
  );
  assert.deepEqual(normalizeServices([]), []);
  assert.equal(normalizeServices('Haircut'), null);
  assert.equal(
    normalizeServices(Array.from({ length: 101 }, (_, i) => `Service ${i}`)),
    null,
  );
});
