/**
 * Booking flow logic — validated headlessly so the business path works with or without WebGL.
 */
import assert from 'node:assert/strict';
import { validateBooking, SERVICES } from '../src/booking.js';

const results = [];
const test = (name, fn) => { try { fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', `${name}: ${e.message}`]); } };

const TODAY = new Date(2026, 11, 2); // Wednesday 2 Dec 2026
const valid = { name: 'Priya Shah', phone: '+91 98765 43210', vehicle: 'Hyundai Creta 2021', service: 'Brake Repair', date: '2026-12-04' };

test('a complete request is accepted', () => {
  const r = validateBooking(valid, TODAY);
  assert.equal(r.valid, true, JSON.stringify(r.errors));
  assert.deepEqual(r.errors, {});
});

test('every offered service is accepted', () => {
  for (const s of SERVICES) {
    assert.equal(validateBooking({ ...valid, service: s }, TODAY).valid, true, `service rejected: ${s}`);
  }
  assert.equal(SERVICES.length, 5, 'expected the five advertised services');
});

test('missing or junk fields are rejected with a message', () => {
  const cases = [
    ['name', ''], ['name', 'P'],
    ['phone', ''], ['phone', 'abc'], ['phone', '123'],
    ['vehicle', ''],
    ['service', ''], ['service', 'Car Wash'],
    ['date', ''], ['date', '04-12-2026'], ['date', 'not-a-date'],
  ];
  for (const [field, value] of cases) {
    const r = validateBooking({ ...valid, [field]: value }, TODAY);
    assert.equal(r.valid, false, `${field}="${value}" should be rejected`);
    assert.ok(r.errors[field], `${field} should report its own error`);
  }
});

test('Indian and international phone formats both pass', () => {
  for (const p of ['+91 98765 43210', '9876543210', '079 4000 1234', '+1 (415) 555-0132']) {
    assert.equal(validateBooking({ ...valid, phone: p }, TODAY).valid, true, `phone rejected: ${p}`);
  }
});

test('past dates are refused, future dates accepted', () => {
  assert.equal(validateBooking({ ...valid, date: '2026-11-30' }, TODAY).valid, false);
  assert.equal(validateBooking({ ...valid, date: '2026-12-02' }, TODAY).valid, true);
  assert.equal(validateBooking({ ...valid, date: '2027-06-15' }, TODAY).valid, true);
});

test('Sunday is closed', () => {
  const sunday = validateBooking({ ...valid, date: '2026-12-06' }, TODAY); // 6 Dec 2026 is a Sunday
  assert.equal(sunday.valid, false, 'Sunday booking should be refused');
  assert.match(sunday.errors.date, /Sunday/);
});

test('whitespace-only input is treated as empty', () => {
  const r = validateBooking({ name: '   ', phone: '   ', vehicle: '  ', service: '', date: ' ' }, TODAY);
  assert.equal(r.valid, false);
  assert.equal(Object.keys(r.errors).length, 5, 'every field should report an error');
});

test('all errors are reported at once (not one per submit)', () => {
  const r = validateBooking({}, TODAY);
  assert.deepEqual(Object.keys(r.errors).sort(), ['date', 'name', 'phone', 'service', 'vehicle']);
});

let failed = 0;
for (const [status, name] of results) { console.log(`${status}  ${name}`); if (status === 'FAIL') failed++; }
console.log(`\n${results.length - failed}/${results.length} booking tests passed`);
process.exit(failed ? 1 : 0);
