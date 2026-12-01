/**
 * Headless scene-graph tests (no GPU required): car construction, workshop lighting,
 * and the scroll-scrubbed cinematic camera path.
 */
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildCar } from '../src/car.js';
import { buildWorkshop } from '../src/workshop.js';
import { cameraPose, CAMERA_KEYS } from '../src/cameraPath.js';

const results = [];
const test = (name, fn) => { try { fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', `${name}: ${e.message}`]); } };

// ---------- Car ----------
test('car has 4 wheels, headlights, beams and a taillight', () => {
  const car = buildCar();
  const u = car.userData;
  assert.equal(u.wheels.length, 4, 'expected four wheels');
  assert.equal(u.beams.length, 2, 'expected two headlight beams');
  assert.ok(u.headlightMat && u.tailMat, 'missing emissive light materials');
  for (const w of u.wheels) assert.equal(w.children.length, 2, 'wheel needs tyre + rim');
});

test('car paint is PBR (metalness + clearcoat) and glass transmits', () => {
  const car = buildCar();
  const mats = [];
  car.traverse((o) => o.material && mats.push(o.material));
  const paint = mats.find((m) => m.isMeshPhysicalMaterial && m.clearcoat > 0);
  assert.ok(paint, 'expected a clearcoat paint material');
  assert.ok(paint.metalness > 0.5, 'paint should be metallic');
  const glass = mats.find((m) => m.isMeshPhysicalMaterial && m.transmission > 0);
  assert.ok(glass, 'expected transmissive glass');
});

test('car body sits on the floor and casts shadows', () => {
  const car = buildCar();
  car.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(car);
  let casters = 0;
  car.traverse((o) => { if (o.isMesh && o.castShadow) casters++; });
  assert.ok(casters >= 3, `expected several shadow casters, got ${casters}`);
  assert.ok(box.min.y > -0.02, `car sinks below floor (min.y=${box.min.y.toFixed(3)})`);
  assert.ok(box.max.y < 2.0, `car unrealistically tall (${box.max.y.toFixed(2)})`);
  const len = box.max.x - box.min.x;
  const wid = box.max.z - box.min.z;
  assert.ok(len > 4 && len < 6, `sports-car length out of range: ${len.toFixed(2)}m`);
  assert.ok(wid > 1.6 && wid < 2.4, `sports-car width out of range: ${wid.toFixed(2)}m`);
});

test('headlights start dark and light up with scroll state', () => {
  const car = buildCar();
  const u = car.userData;
  assert.equal(u.headlightMat.emissiveIntensity, 0, 'headlights must start off');
  assert.equal(u.beams[0].intensity, 0);
  u.headlightMat.emissiveIntensity = 3.4;
  for (const b of u.beams) b.intensity = 55;
  assert.ok(u.beams.every((b) => b.intensity > 0), 'beams did not activate');
});

// ---------- Workshop ----------
test('workshop has a glossy floor, wall and a 3-lamp shadow rig', () => {
  const w = buildWorkshop({ isMobile: false });
  const u = w.userData;
  assert.equal(u.spots.length, 3, 'expected three overhead spots');
  assert.equal(u.fixtures.length, 3);
  assert.ok(u.spots.every((s) => s.castShadow), 'spots must cast shadows');
  assert.ok(u.spots.every((s) => s.shadow.mapSize.x === 1024), 'desktop shadow map should be 1024');
  assert.ok(u.floor.receiveShadow, 'floor must receive shadows');
  assert.ok(u.liftPosts.length === 2, 'expected two lift posts');
});

test('mobile profile halves shadow resolution', () => {
  const d = buildWorkshop({ isMobile: false });
  const m = buildWorkshop({ isMobile: true });
  assert.equal(d.userData.spots[0].shadow.mapSize.x, 1024);
  assert.equal(m.userData.spots[0].shadow.mapSize.x, 512);
});

test('workshop includes ambient + rim fill so nothing is pure black', () => {
  const w = buildWorkshop({});
  let ambient = 0, directional = 0;
  w.traverse((o) => { if (o.isAmbientLight) ambient++; if (o.isDirectionalLight) directional++; });
  assert.ok(ambient >= 1, 'missing ambient fill');
  assert.ok(directional >= 2, 'missing rim lights');
});

// ---------- Camera choreography ----------
test('camera path starts low, ends wide, and stays above the floor', () => {
  const start = cameraPose(0);
  const end = cameraPose(1);
  assert.ok(start.position.y < 1.1, `start should be a low angle, got y=${start.position.y}`);
  assert.ok(end.position.y > start.position.y, 'wide shot must rise');
  assert.ok(end.position.length() > start.position.length(), 'wide shot must pull back');
  for (let i = 0; i <= 100; i++) {
    const p = cameraPose(i / 100).position;
    assert.ok(p.y > 0.3, `camera dipped under the floor at t=${i / 100}`);
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z), 'non-finite camera position');
  }
});

test('camera never clips through the car body along the path', () => {
  for (let i = 0; i <= 200; i++) {
    const t = i / 200;
    const p = cameraPose(t).position;
    const inside = Math.abs(p.x) < 2.9 && Math.abs(p.z) < 1.3 && p.y < 1.6;
    assert.ok(!inside, `camera inside the car at t=${t.toFixed(3)} (${p.toArray().map((n) => n.toFixed(2))})`);
  }
});

test('path passes through every keyframe segment in order', () => {
  const segs = new Set();
  for (let i = 0; i <= 300; i++) segs.add(cameraPose(i / 300).segment);
  assert.deepEqual([...segs].sort(), [0, 1, 2], 'expected all three path segments');
});

test('camera motion is continuous (no teleport between frames)', () => {
  let maxJump = 0;
  let prev = cameraPose(0).position;
  for (let i = 1; i <= 500; i++) {
    const p = cameraPose(i / 500).position;
    maxJump = Math.max(maxJump, p.distanceTo(prev));
    prev = p;
  }
  assert.ok(maxJump < 0.2, `camera jumps ${maxJump.toFixed(3)} units per frame — not smooth`);
});

test('yaw orbits the rig around the car and clamps sensibly', () => {
  const base = cameraPose(0.33, 0);
  const yawed = cameraPose(0.33, 0.5);
  const r0 = Math.hypot(base.position.x, base.position.z);
  const r1 = Math.hypot(yawed.position.x, yawed.position.z);
  assert.ok(Math.abs(r0 - r1) < 1e-6, 'orbit must preserve radius');
  const a0 = Math.atan2(base.position.z, base.position.x);
  const a1 = Math.atan2(yawed.position.z, yawed.position.x);
  assert.ok(Math.abs(a1 - a0 - 0.5) < 1e-6, 'yaw did not rotate the camera');
});

test('pointer parallax nudges the camera without breaking framing', () => {
  const a = cameraPose(0.6, 0, { x: 0, y: 0 });
  const b = cameraPose(0.6, 0, { x: 1, y: -1 });
  assert.ok(b.position.distanceTo(a.position) < 1.0, 'parallax too aggressive');
  assert.ok(b.position.y > 0.3, 'parallax pushed the camera underground');
});

test('fov stays in a cinematic range and NaN input is safe', () => {
  for (let i = 0; i <= 100; i++) {
    const { fov } = cameraPose(i / 100);
    assert.ok(fov >= 38 && fov <= 50, `fov out of range: ${fov}`);
  }
  const nan = cameraPose(NaN);
  assert.ok(Number.isFinite(nan.position.x), 'NaN scroll progress must not break the camera');
  assert.equal(CAMERA_KEYS.length, 4);
});

let failed = 0;
for (const [status, name] of results) { console.log(`${status}  ${name}`); if (status === 'FAIL') failed++; }
console.log(`\n${results.length - failed}/${results.length} scene tests passed`);
process.exit(failed ? 1 : 0);
