/**
 * Reduced-motion / mobile boot of the same page (separate process so main.js re-executes).
 * Verifies the accessibility and mobile branches are genuinely taken, and that the business
 * features (booking, contact, compare slider) still work without smooth scroll or WebGL.
 *
 * node --import ./tests/register-hooks.mjs tests/ui-reduced-motion.test.mjs
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootDom, collect } from './dom-boot.mjs';

const env = await bootDom({ reducedMotion: true, mobile: true, webgl: false });
const { window, $, $$, fire, calls } = env;

const results = [];
const test = async (name, fn) => { try { await fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', `${name}: ${e.message}`]); } };

await test('Lenis smooth scroll is disabled under prefers-reduced-motion', () => {
  const cls = window.document.documentElement.className;
  assert.ok(!/lenis/.test(cls), `<html> should not carry lenis classes, got "${cls}"`);
});

await test('anchor navigation falls back to native scrollIntoView', () => {
  const before = calls.scrollIntoView;
  fire($('a[href="#booking"]'), 'click');
  assert.ok(calls.scrollIntoView > before, 'expected native scrolling when Lenis is off');
  window.document.documentElement.scrollTop = 0;
});

await test('the scroll-driven timeline still exists (scroll, not autoplay)', async () => {
  const ScrollTrigger = await env.scrollTrigger();
  const hero = ScrollTrigger.getAll().find((t) => t.trigger?.id === 'heroSpacer');
  assert.ok(hero, 'hero scrub timeline must still drive the scene under reduced motion');
  assert.ok(hero.vars.scrub, 'must remain scroll-locked');
});

await test('reduced-motion CSS actually disables transitions and smooth scrolling', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.ok(/@media \(prefers-reduced-motion: reduce\)/.test(css), 'missing reduced-motion block');
  const block = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.match(block, /animation-duration:\s*\.01ms/, 'animations must be neutralised');
  assert.match(block, /transition-duration:\s*\.01ms/, 'transitions must be neutralised');
  assert.match(block, /scroll-behavior:\s*auto/, 'smooth scrolling must be disabled');
});

await test('mobile layout rules exist (shorter scroll run, no fixed-width desktop chrome)', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.ok(/@media\(max-width:860px\)\{\.hero-spacer\{height:300vh\}/.test(css), 'mobile scroll run should be shorter');
  assert.ok(/@media\(max-width:480px\)/.test(css), 'missing small-phone rules');
  assert.ok(/\.burger\{display:block\}/.test(css), 'mobile menu button must appear');
});

await test('WebGL fallback still shown and booking still reachable without 3D', () => {
  assert.equal($('#heroFallback').hidden, false);
  assert.equal($('#webgl').hidden, true);
  assert.ok($('#heroFallback a[href="#booking"]'), 'fallback must route to booking');
});

await test('booking completes end-to-end under reduced motion', () => {
  const d = new Date(); d.setDate(d.getDate() + 4);
  while (d.getDay() === 0) d.setDate(d.getDate() + 1);
  const form = $('#bookingForm');
  form.elements.name.value = 'Vikram Rao';
  form.elements.phone.value = '9876543210';
  form.elements.vehicle.value = 'Maruti Swift 2019';
  form.elements.service.value = 'Vehicle Diagnostics';
  form.elements.date.value = d.toISOString().split('T')[0];
  fire(form, 'submit');
  const status = $('#bookingStatus');
  assert.ok(status.className.includes('ok'), `expected success, got "${status.className}" / ${status.textContent}`);
  assert.match(status.textContent, /BK-\d+/);
  assert.equal(JSON.parse(window.localStorage.getItem('apex_bookings')).length, 1);
});

await test('compare slider and mobile nav still work', () => {
  const handle = $('#compareHandle');
  fire(handle, 'keydown', { key: 'ArrowRight' });
  assert.equal(handle.getAttribute('aria-valuenow'), '55');
  fire($('#burger'), 'click');
  assert.equal($('#mobileMenu').classList.contains('open'), true);
  assert.ok($$('a[href^="tel:"]').length >= 1, 'phone CTA must survive every mode');
});

const { failed, total } = collect(results);
console.log(`\n${total - failed}/${total} reduced-motion/mobile tests passed`);
env.close();
process.exit(failed ? 1 : 0);
