/**
 * DOM integration test (desktop, motion allowed, no WebGL in jsdom).
 * Boots index.html and executes the real src/main.js, then asserts on actual behaviour:
 * WebGL fallback, loader hand-off, booking flow end-to-end, compare slider, navigation.
 *
 * node --import ./tests/register-hooks.mjs tests/ui.test.mjs
 */
import assert from 'node:assert/strict';
import { bootDom, collect } from './dom-boot.mjs';

const env = await bootDom({ reducedMotion: false, mobile: false, webgl: false });
const { window, $, $$, fire } = env;

const results = [];
const test = async (name, fn) => { try { await fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', `${name}: ${e.message}`]); } };

function futureWorkday(offset = 3) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  while (d.getDay() === 0) d.setDate(d.getDate() + 1); // workshop is closed on Sundays
  return d.toISOString().split('T')[0];
}

function fillForm({ name = 'Priya Shah', phone = '+91 98765 43210', vehicle = 'Hyundai Creta 2021', service = 'Brake Repair', date = futureWorkday(), notes = 'Squealing at low speed' } = {}) {
  const form = $('#bookingForm');
  form.elements.name.value = name;
  form.elements.phone.value = phone;
  form.elements.vehicle.value = vehicle;
  form.elements.service.value = service;
  form.elements.date.value = date;
  form.elements.notes.value = notes;
  fire(form, 'submit');
  return form;
}

// ---------- WebGL fallback ----------
await test('WebGL unavailable → canvas hidden, static fallback shown, loader dismissed', () => {
  assert.equal($('#webgl').hidden, true, 'canvas should be hidden without WebGL');
  assert.equal($('#heroFallback').hidden, false, 'fallback panel should be visible');
  const loader = $('#heroLoader');
  assert.ok(loader.classList.contains('gone') || loader.hidden, 'loader must not stay on screen');
  assert.match($('#heroFallback').textContent, /Booking and contact still work/, 'fallback must reassure the user');
  assert.ok($('#heroFallback').querySelector('a[href="#booking"]'), 'fallback must link to booking');
});

await test('the real GSAP timeline registered scrubbed scroll triggers', async () => {
  const ScrollTrigger = await env.scrollTrigger();
  const all = ScrollTrigger.getAll();
  assert.ok(all.length >= 2, `expected hero + section triggers, got ${all.length}`);
  const hero = all.find((t) => t.trigger?.id === 'heroSpacer');
  assert.ok(hero, 'hero trigger must be bound to #heroSpacer');
  assert.ok(hero.vars.scrub, 'hero timeline must be scrubbed (scroll-locked, not free-running)');
  assert.ok($('#progressBar'), 'scroll progress bar missing');
});

// ---------- Booking flow ----------
await test('booking form is wired: five services, no past dates, live region', () => {
  const form = $('#bookingForm');
  const options = [...form.elements.service.options].map((o) => o.value).filter(Boolean);
  assert.equal(options.length, 5, `expected 5 services, got ${options.length}`);
  assert.equal(form.elements.date.min, new Date().toISOString().split('T')[0]);
  assert.equal($('#bookingStatus').getAttribute('aria-live'), 'polite');
});

await test('clicking a service card pre-selects that service', () => {
  fire($('[data-service="Suspension Repair"]'), 'click');
  assert.equal($('#bookingForm').elements.service.value, 'Suspension Repair');
});

await test('invalid submit is rejected per-field and never stored', () => {
  window.localStorage.removeItem('apex_bookings');
  const form = fillForm({ name: '', phone: 'abc', date: '2020-01-01' });
  for (const f of ['name', 'phone', 'date']) {
    assert.ok(form.elements[f].classList.contains('error'), `${f} should be flagged`);
    assert.equal(form.elements[f].getAttribute('aria-invalid'), 'true');
  }
  const status = $('#bookingStatus');
  assert.ok(status.className.includes('err'), `expected error state, got "${status.className}"`);
  assert.ok(status.textContent.length > 0, 'user must see a message');
  assert.equal(window.localStorage.getItem('apex_bookings'), null, 'invalid request must not be stored');
});

await test('valid submit confirms with a reference, persists and resets the form', () => {
  const form = fillForm();
  const status = $('#bookingStatus');
  assert.ok(status.className.includes('ok'), `expected success, got "${status.className}" / ${status.textContent}`);
  const ref = status.textContent.match(/BK-\d+/);
  assert.ok(ref, `no booking reference in "${status.textContent}"`);
  assert.ok(status.querySelector('a[href^="https://wa.me/"]'), 'WhatsApp handoff link missing');

  const stored = JSON.parse(window.localStorage.getItem('apex_bookings'));
  assert.equal(stored.length, 1, 'booking not persisted');
  assert.equal(stored[0].id, ref[0]);
  assert.equal(stored[0].service, 'Brake Repair');
  assert.equal(stored[0].phone, '+91 98765 43210');
  assert.ok(stored[0].createdAt, 'missing timestamp');

  assert.equal(form.elements.name.value, '', 'form should reset after success');
  assert.equal(form.elements.service.value, '');
  assert.equal(form.elements.date.min, new Date().toISOString().split('T')[0], 'min date must be re-applied after reset');
});

await test('Sunday requests are refused by the UI', () => {
  const d = new Date(); d.setDate(d.getDate() + 5);
  while (d.getDay() !== 0) d.setDate(d.getDate() + 1);
  fillForm({ date: d.toISOString().split('T')[0] });
  const status = $('#bookingStatus');
  assert.ok(status.className.includes('err'), 'Sunday should be rejected');
  assert.match(status.textContent, /Sunday/i);
});

await test('bookings accumulate with unique references', () => {
  fillForm();
  fillForm({ name: 'Arjun Mehta', service: 'Engine Repair' });
  const stored = JSON.parse(window.localStorage.getItem('apex_bookings'));
  assert.ok(stored.length >= 2, `expected the queue to grow, got ${stored.length}`);
  assert.notEqual(stored.at(-1).id, stored[0].id, 'reference ids must be unique');
});

// ---------- Compare slider ----------
await test('before/after slider responds to keyboard and exposes ARIA state', () => {
  const handle = $('#compareHandle');
  assert.equal(handle.getAttribute('aria-valuenow'), '50', 'should start at 50%');
  fire(handle, 'keydown', { key: 'ArrowRight' });
  assert.equal(handle.getAttribute('aria-valuenow'), '55');
  fire(handle, 'keydown', { key: 'ArrowLeft' });
  fire(handle, 'keydown', { key: 'ArrowLeft' });
  assert.equal(handle.getAttribute('aria-valuenow'), '45');
  assert.equal(handle.style.left, '45%');
  assert.ok($('#compareBefore').style.clipPath?.includes('inset'), 'before layer should be clipped');
  assert.ok($('.compare-before img.graded'), 'before image must be present');
});

await test('compare slider clamps at both ends', () => {
  const handle = $('#compareHandle');
  for (let i = 0; i < 40; i++) fire(handle, 'keydown', { key: 'ArrowLeft' });
  assert.equal(handle.getAttribute('aria-valuenow'), '0');
  for (let i = 0; i < 60; i++) fire(handle, 'keydown', { key: 'ArrowRight' });
  assert.equal(handle.getAttribute('aria-valuenow'), '100');
  fire(handle, 'keydown', { key: 'ArrowLeft' });
  assert.equal(handle.getAttribute('aria-valuenow'), '95');
});

// ---------- Navigation & content ----------
await test('mobile menu toggles and closes after navigation', () => {
  const burger = $('#burger');
  const menu = $('#mobileMenu');
  assert.equal(burger.getAttribute('aria-expanded'), 'false');
  fire(burger, 'click');
  assert.equal(menu.classList.contains('open'), true);
  assert.equal(burger.getAttribute('aria-expanded'), 'true');
  fire(menu.querySelector('a'), 'click');
  assert.equal(menu.classList.contains('open'), false);
});

await test('every anchor resolves to a real section', () => {
  const anchors = $$('a[href^="#"]').map((a) => a.getAttribute('href')).filter((h) => h.length > 1);
  assert.ok(anchors.length >= 10, 'expected a fully linked page');
  for (const href of new Set(anchors)) assert.ok(window.document.querySelector(href), `dead anchor: ${href}`);
});

await test('booking and contact actions stay reachable', () => {
  assert.ok($$('a[href="#booking"]').length >= 6, 'booking CTAs should appear throughout the page');
  assert.ok($('a[href^="tel:"]'), 'phone CTA missing');
  assert.ok($('a[href^="mailto:"]'), 'email CTA missing');
  assert.ok($('.skip'), 'skip link missing');
});

await test('lazy map, alt text and intrinsic image sizes (no layout shift)', () => {
  const iframe = $('.map-frame iframe');
  assert.ok(iframe?.getAttribute('loading') === 'lazy', 'map should lazy-load');
  const imgs = $$('img');
  assert.ok(imgs.length >= 5, 'expected the generated imagery to be wired in');
  for (const img of imgs) {
    assert.ok(img.getAttribute('alt'), `missing alt on ${img.getAttribute('src')}`);
    assert.ok(img.getAttribute('width') && img.getAttribute('height'), `missing dimensions on ${img.getAttribute('src')}`);
  }
  assert.equal($$('h1').length, 1, 'page must have exactly one h1');
  assert.ok($$('h2').length >= 8, 'each section needs a heading');
});

await test('section reveals did not leave business content invisible', () => {
  assert.notEqual($('#bookingForm').style.opacity, '0', 'booking form must be visible');
  assert.notEqual($('#booking').style.visibility, 'hidden', 'booking section must be visible');
});

const { failed, total } = collect(results);
console.log(`\n${total - failed}/${total} UI integration tests passed`);
env.close();
process.exit(failed ? 1 : 0);
