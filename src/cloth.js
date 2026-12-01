import * as THREE from 'three';

/**
 * Real-time Verlet cloth simulation (stable, mobile-aware).
 * - Plane grid draped over an ellipsoid approximation of the car
 * - Gravity + wind (curl-ish noise) + pinned top edge
 * - Collision: ellipsoid push-out + floor clamp
 * - Scroll `reveal` (0..1) progressively unpins rows so cloth falls away
 * Technique adapted from classic Verlet cloth (three.js cloth example) — original code, no copied assets.
 */
export class Cloth {
  constructor({ width = 5.4, height = 3.5, segX = 24, segY = 16, isMobile = false, reducedMotion = false } = {}) {
    this.reducedMotion = reducedMotion;
    this.segX = isMobile ? Math.min(segX, 14) : segX;
    this.segY = isMobile ? Math.min(segY, 10) : segY;
    this.iterations = isMobile ? 2 : 3;
    this.reveal = 0;       // 0 = fully draped, 1 = fully fallen
    this.windStrength = 0.35;
    this.time = 0;

    const geo = new THREE.PlaneGeometry(width, height, this.segX, this.segY);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x2e2e33, roughness: 0.85, metalness: 0.05,
      side: THREE.DoubleSide, envMapIntensity: 0.5,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.castShadow = !reducedMotion; this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;

    const pos = geo.attributes.position;
    this.particles = []; this.prev = []; this.pinned = [];
    for (let i = 0; i < pos.count; i++) {
      const p = new THREE.Vector3().fromBufferAttribute(pos, i);
      // Drape: raise centre over car, droop edges
      const d = Math.sqrt((p.x / 2.6) ** 2 + (p.z / 1.7) ** 2);
      p.y = 1.55 * Math.max(0, 1 - d * d * 0.9) + 0.05;
      this.particles.push(p); this.prev.push(p.clone());
      this.pinned.push(false);
    }
    // Pin the back edge row (z = -height/2) initially
    for (let i = 0; i < pos.count; i++) {
      if (this.particles[i].z < -height / 2 + 0.01) this.pinned[i] = true;
    }
    this.constraints = [];
    const idx = (x, y) => y * (this.segX + 1) + x;
    for (let y = 0; y < this.segY; y++) for (let x = 0; x < this.segX; x++) {
      this.constraints.push([idx(x, y), idx(x + 1, y)]);
      this.constraints.push([idx(x, y), idx(x, y + 1)]);
    }
    this.rest = this.constraints.map(([a, b]) => this.particles[a].distanceTo(this.particles[b]));
    // Ellipsoid collision params (car approx: centre 0,0.7,0 radii 2.6,0.75,1.05)
    this.center = new THREE.Vector3(0, 0.7, 0);
    this.radii = new THREE.Vector3(2.6, 0.78, 1.08);
  }

  step(dt, wind = 1) {
    this.time += dt;
    const g = new THREE.Vector3(0, -9.8, 0);
    const w = this.windStrength * wind;
    const windVec = new THREE.Vector3(
      Math.sin(this.time * 1.3) * w + 0.4 * w,
      Math.sin(this.time * 2.1) * 0.15 * w,
      Math.cos(this.time * 0.9) * 0.6 * w
    );
    const damping = 0.985;
    const dt2 = Math.min(dt, 0.033) ** 2;
    // Unpin progressively with reveal: rows from front (z max) release first
    const releaseZ = THREE.MathUtils.lerp(1.7, -1.7, this.reveal);
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const isPinned = this.pinned[i] && p.z < releaseZ;
      if (isPinned) { this.prev[i].copy(p); continue; }
      const vel = p.clone().sub(this.prev[i]).multiplyScalar(damping);
      this.prev[i].copy(p);
      p.add(vel).addScaledVector(g, dt2).addScaledVector(windVec, dt2 * 6);
    }
    // Constraint iterations
    for (let k = 0; k < this.iterations; k++) {
      for (let c = 0; c < this.constraints.length; c++) {
        const [a, b] = this.constraints[c];
        const pa = this.particles[a], pb = this.particles[b];
        const delta = pb.clone().sub(pa);
        const dist = Math.max(delta.length(), 1e-6);
        const diff = (dist - this.rest[c]) / dist;
        const pinA = this.pinned[a] && pa.z < releaseZ;
        const pinB = this.pinned[b] && pb.z < releaseZ;
        if (pinA && pinB) continue;
        if (pinA) pb.addScaledVector(delta, -diff);
        else if (pinB) pa.addScaledVector(delta, diff);
        else { pa.addScaledVector(delta, diff * 0.5); pb.addScaledVector(delta, -diff * 0.5); }
      }
      // Collisions (pinned particles are anchors — never move them)
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        if (this.pinned[i] && p.z < releaseZ) continue;
        const n = new THREE.Vector3((p.x - this.center.x) / this.radii.x, (p.y - this.center.y) / this.radii.y, (p.z - this.center.z) / this.radii.z);
        const d = n.length();
        if (d < 1 && d > 1e-6) {
          n.normalize().multiply(this.radii);
          p.copy(this.center).add(n);
        }
        if (p.y < 0.03) p.y = 0.03; // floor
      }
    }
    // Write to geometry
    const pos = this.mesh.geometry.attributes.position;
    for (let i = 0; i < this.particles.length; i++) pos.setXYZ(i, this.particles[i].x, this.particles[i].y, this.particles[i].z);
    pos.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }

  /** Lower solver cost on weak GPUs */
  setQuality(iterations, windScale = 1) {
    this.iterations = iterations;
    this.windStrength *= windScale;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
