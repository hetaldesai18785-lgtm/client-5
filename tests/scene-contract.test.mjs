/**
 * Static contract tests: every DOM id/selector the JS depends on must exist in index.html,
 * and the GPU smoke module must build valid buffers, shaders and draw ranges.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Smoke } from '../src/smoke.js';

const results = [];
const test = (name, fn) => { try { fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', `${name}: ${e.message}`]); } };
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');

test('all getElementById targets exist in index.html', () => {
  const js = ['main.js', 'booking.js'].map(src).join('\n');
  const ids = [...js.matchAll(/getElementById\(['"]([\w-]+)['"]\)/g)].map((m) => m[1]);
  assert.ok(ids.length >= 8, `expected several id lookups, found ${ids.length}`);
  for (const id of new Set(ids)) {
    assert.ok(html.includes(`id="${id}"`), `missing #${id} in index.html`);
  }
});

test('scroll trigger hook (#heroSpacer) and canvas exist', () => {
  assert.ok(html.includes('id="heroSpacer"'), 'missing #heroSpacer scroll driver');
  assert.ok(html.includes('id="webgl"'), 'missing #webgl canvas');
  assert.ok(html.includes('id="heroFallback"'), 'missing WebGL fallback node');
});

test('required business sections are present', () => {
  for (const id of ['intro', 'services', 'gallery', 'equipment', 'reviews', 'booking', 'contact']) {
    assert.ok(html.includes(`id="${id}"`), `missing section #${id}`);
  }
  for (const label of ['Engine Repair', 'Brake Repair', 'Suspension Repair', 'Vehicle Diagnostics', 'General Maintenance']) {
    assert.ok(html.includes(label), `missing service ${label}`);
  }
});

test('booking form fields match the validation contract', () => {
  for (const f of ['name', 'phone', 'vehicle', 'service', 'date', 'notes']) {
    assert.ok(html.includes(`name="${f}"`), `missing booking field ${f}`);
  }
  assert.ok(html.includes('id="bookingStatus"'), 'missing live region for booking feedback');
});

test('smoke builds one draw call with per-particle seeds', () => {
  const s = new Smoke({ isMobile: false });
  const geo = s.points.geometry;
  assert.equal(geo.attributes.position.itemSize, 3);
  assert.equal(geo.attributes.aSeed.itemSize, 4);
  assert.equal(geo.attributes.position.count, s.count);
  assert.ok(geo.drawRange.count === s.count, 'draw range should match particle budget');
});

test('smoke shaders compile-ready (attributes/uniforms wired)', () => {
  const s = new Smoke({});
  assert.ok(s.mat.vertexShader.includes('aSeed'), 'vertex shader must read aSeed');
  assert.ok(s.mat.vertexShader.includes('gl_PointSize'), 'must size point sprites');
  assert.ok(s.mat.fragmentShader.includes('uTex'), 'fragment shader must sample the sprite');
  assert.ok(s.mat.uniforms.uTime && s.mat.uniforms.uOpacity, 'missing uniforms');
  assert.equal(s.mat.depthWrite, false, 'depthWrite must be off to limit overdraw');
  assert.equal(s.mat.transparent, true);
});

test('smoke particle budget drops on mobile and adapts at runtime', () => {
  const d = new Smoke({ isMobile: false });
  const m = new Smoke({ isMobile: true });
  assert.ok(m.count < d.count, 'mobile must simulate fewer particles');
  m.setCount(10); assert.equal(m.count, 10);
  m.setCount(1e6); assert.ok(m.count <= m.maxCount, 'setCount must clamp to the buffer size');
  m.setOpacity(0.5); assert.equal(m.mat.uniforms.uOpacity.value, 0.5);
  m.setTime(3); assert.equal(m.mat.uniforms.uTime.value, 3);
});

test('no external 3D asset is required at runtime (placeholder-free startup)', () => {
  const all = ['scene.js', 'car.js', 'cloth.js', 'smoke.js'].map(src).join('\n');
  assert.ok(!all.includes('GLTFLoader(') || all.includes('assets/car.glb'), 'if GLTF is used it must point at the manifest asset');
  assert.ok(all.includes('RoomEnvironment'), 'expected generated PMREM environment');
});

let failed = 0;
for (const [status, name] of results) { console.log(`${status}  ${name}`); if (status === 'FAIL') failed++; }
console.log(`\n${results.length - failed}/${results.length} contract tests passed`);
process.exit(failed ? 1 : 0);
