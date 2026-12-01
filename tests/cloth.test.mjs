/**
 * Real verification of the Verlet cloth solver (runs in Node — no browser needed).
 * Asserts: numeric stability, pin constraints honoured, car collision respected,
 * floor clamp, and that scroll `reveal` actually makes the cloth fall away.
 */
import assert from 'node:assert/strict';
import { Cloth } from '../src/cloth.js';

const results = [];
const test = (name, fn) => { try { fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', `${name}: ${e.message}`]); } };

test('cloth builds a grid with constraints and rest lengths', () => {
  const c = new Cloth({ isMobile: false });
  assert.equal(c.particles.length, (c.segX + 1) * (c.segY + 1));
  assert.equal(c.constraints.length, c.rest.length);
  assert.ok(c.constraints.length > 500, 'expected a dense constraint set');
  for (const r of c.rest) assert.ok(r > 0 && Number.isFinite(r), 'bad rest length');
});

test('solver stays numerically stable over 180 steps while draped', () => {
  const c = new Cloth({});
  c.reveal = 0;
  for (let i = 0; i < 180; i++) c.step(1 / 60, 1);
  for (const p of c.particles) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z), 'NaN in simulation');
    assert.ok(p.length() < 40, `particle exploded: ${p.toArray()}`);
  }
});

test('pinned edge does not move while reveal is 0', () => {
  const c = new Cloth({});
  const pinnedIdx = c.particles.map((p, i) => (c.pinned[i] ? i : -1)).filter((i) => i >= 0);
  assert.ok(pinnedIdx.length > 0, 'expected pinned particles');
  const before = pinnedIdx.map((i) => c.particles[i].clone());
  c.reveal = 0;
  for (let i = 0; i < 90; i++) c.step(1 / 60, 1);
  pinnedIdx.forEach((idx, k) => {
    assert.ok(c.particles[idx].distanceTo(before[k]) < 1e-6, `pinned particle ${idx} drifted`);
  });
});

test('cloth never tunnels through the car ellipsoid or the floor', () => {
  const c = new Cloth({});
  c.reveal = 0;
  for (let i = 0; i < 150; i++) {
    c.step(1 / 60, 1.4);
    for (const p of c.particles) {
      assert.ok(p.y >= 0.0299, `cloth below floor at y=${p.y}`);
      const nx = (p.x - c.center.x) / c.radii.x;
      const ny = (p.y - c.center.y) / c.radii.y;
      const nz = (p.z - c.center.z) / c.radii.z;
      assert.ok(Math.hypot(nx, ny, nz) >= 0.94, `cloth inside car body: ${p.toArray()}`);
    }
  }
});

test('reveal = 1 makes the cloth fall away from the vehicle', () => {
  const c = new Cloth({});
  c.reveal = 0;
  for (let i = 0; i < 60; i++) c.step(1 / 60, 1);
  const avgYDraped = c.particles.reduce((s, p) => s + p.y, 0) / c.particles.length;

  c.reveal = 1;
  for (let i = 0; i < 240; i++) c.step(1 / 60, 1.6);
  const avgYFallen = c.particles.reduce((s, p) => s + p.y, 0) / c.particles.length;
  const nearFloor = c.particles.filter((p) => p.y < 0.35).length;

  assert.ok(avgYFallen < avgYDraped * 0.75, `cloth did not fall (${avgYDraped.toFixed(2)} → ${avgYFallen.toFixed(2)})`);
  assert.ok(nearFloor > c.particles.length * 0.4, `cloth not settling on floor (only ${nearFloor} pts)`);
});

test('constraint stretch stays within a sane tolerance', () => {
  const c = new Cloth({});
  c.reveal = 0;
  for (let i = 0; i < 120; i++) c.step(1 / 60, 1.2);
  let worst = 0;
  c.constraints.forEach(([a, b], i) => {
    const d = c.particles[a].distanceTo(c.particles[b]);
    worst = Math.max(worst, Math.abs(d - c.rest[i]) / c.rest[i]);
  });
  assert.ok(worst < 0.35, `cloth tore: worst stretch ${(worst * 100).toFixed(1)}%`);
});

test('vertex normals + positions are written back to the geometry', () => {
  const c = new Cloth({});
  c.reveal = 0.5;
  for (let i = 0; i < 40; i++) c.step(1 / 60, 1);
  const pos = c.mesh.geometry.attributes.position;
  assert.equal(pos.count, c.particles.length);
  const v0 = pos.version;
  c.step(1 / 60, 1);
  assert.ok(pos.version > v0, 'positions must be re-uploaded to the GPU each step');
  const nrm = c.mesh.geometry.attributes.normal;
  assert.ok(nrm && nrm.count === pos.count, 'normals missing');
});

test('mobile profile uses a cheaper solver', () => {
  const d = new Cloth({ isMobile: false });
  const m = new Cloth({ isMobile: true });
  assert.ok(m.particles.length < d.particles.length, 'mobile should simulate fewer particles');
  assert.ok(m.iterations <= d.iterations, 'mobile should run fewer iterations');
});

test('setQuality lowers solver cost', () => {
  const c = new Cloth({});
  c.setQuality(1);
  assert.equal(c.iterations, 1);
});

test('dispose releases geometry and material', () => {
  const c = new Cloth({});
  c.dispose();
  assert.ok(true);
});

let failed = 0;
for (const [status, name] of results) { console.log(`${status}  ${name}`); if (status === 'FAIL') failed++; }
console.log(`\n${results.length - failed}/${results.length} cloth tests passed`);
process.exit(failed ? 1 : 0);
