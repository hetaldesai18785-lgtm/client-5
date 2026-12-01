import * as THREE from 'three';

/**
 * GPU particle smoke — single draw call, custom shader.
 * Particles drift with curl-ish turbulence in the vertex shader;
 * soft round sprites with per-particle life fade. depthWrite off to limit overdraw.
 */
function smokeTexture() {
  // Procedural radial sprite as a DataTexture — no canvas/DOM dependency, works headless.
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size * 2 - 1;
      const dy = (y + 0.5) / size * 2 - 1;
      const d = Math.min(1, Math.hypot(dx, dy));
      const a = Math.pow(1 - d, 2.2);          // soft falloff
      const i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(a * 255);
    }
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.needsUpdate = true;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  return t;
}

export class Smoke {
  constructor({ count = 260, isMobile = false, reducedMotion = false } = {}) {
    this.maxCount = isMobile ? Math.min(count, 100) : count;
    this.count = reducedMotion ? Math.min(this.maxCount, 60) : this.maxCount;
    this.opacity = 0.35;
    // Allocate for maxCount so setCount() can raise/lower the budget without rebuilding.
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(this.maxCount * 3);
    const seed = new Float32Array(this.maxCount * 4); // x,y,z, phase
    for (let i = 0; i < this.maxCount; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 10;
      pos[i * 3 + 1] = Math.random() * 1.2 + 0.1;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 6;
      seed[i * 4] = Math.random() * Math.PI * 2;
      seed[i * 4 + 1] = 0.5 + Math.random() * 0.8;   // speed
      seed[i * 4 + 2] = 1.2 + Math.random() * 2.2;   // size
      seed[i * 4 + 3] = Math.random();               // life offset
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uTex: { value: smokeTexture() }, uOpacity: { value: this.opacity } },
      vertexShader: `
        attribute vec4 aSeed; uniform float uTime; varying float vFade; varying float vPhase;
        void main(){
          vec3 p = position;
          float t = uTime * aSeed.y + aSeed.w * 20.0;
          p.x += sin(t + aSeed.x) * 0.9 + mod(t * 0.35, 9.0) - 4.5;
          p.y += sin(t * 0.7 + aSeed.x * 2.0) * 0.35 + 0.15;
          p.z += cos(t * 0.8 + aSeed.x) * 0.7;
          float life = fract(t * 0.08);
          vFade = smoothstep(0.0, 0.25, life) * (1.0 - smoothstep(0.6, 1.0, life));
          vPhase = aSeed.x;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = aSeed.z * (140.0 / -mv.z) * (0.6 + life * 1.4);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform sampler2D uTex; uniform float uOpacity; varying float vFade; varying float vPhase;
        void main(){
          vec4 tex = texture2D(uTex, gl_PointCoord);
          gl_FragColor = vec4(vec3(0.75, 0.76, 0.78), tex.a * vFade * uOpacity);
        }`,
    });
    geo.setDrawRange(0, this.count);
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }
  /** Cut the simulated particle budget without rebuilding buffers */
  setCount(n) {
    this.count = Math.max(0, Math.min(n, this.maxCount));
    this.points.geometry.setDrawRange(0, this.count);
  }
  dispose() {
    this.points.geometry.dispose();
    this.mat.uniforms.uTex.value.dispose();
    this.mat.dispose();
  }
  setTime(t) { this.mat.uniforms.uTime.value = t; }
  setOpacity(o) { this.opacity = o; this.mat.uniforms.uOpacity.value = o; }
}
