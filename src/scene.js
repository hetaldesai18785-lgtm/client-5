import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { buildCar } from './car.js';
import { buildWorkshop } from './workshop.js';
import { cameraPose } from './cameraPath.js';
import { Cloth } from './cloth.js';
import { Smoke } from './smoke.js';

/**
 * Cinematic workshop scene (vanilla Three.js — no React needed for this project).
 * - PMREM RoomEnvironment → HDR-style IBL for PBR reflections (generated, zero downloads)
 * - Glossy floor, 3-lamp overhead spot rig with shadows, rim light, bay markings
 * - Procedural PBR sports car (placeholder — swap for licensed GLB, see docs/ASSET_MANIFEST.md)
 * - Verlet cloth (real physics) + GPU point-sprite smoke (custom shaders)
 * - Scroll-scrubbed camera path + pointer parallax, adaptive pixel ratio, full dispose()
 */
export class WorkshopScene {
  constructor(canvas, { isMobile = false, reducedMotion = false } = {}) {
    this.canvas = canvas;
    this.isMobile = isMobile;
    this.reducedMotion = reducedMotion;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile, powerPreference: 'high-performance' });
    this.basePixelRatio = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
    this.renderer.setPixelRatio(this.basePixelRatio);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = isMobile ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070708);
    this.scene.fog = new THREE.FogExp2(0x070708, 0.045);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(this.renderer), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
    this.camera.position.set(-6.5, 1.1, 4.2);

    const workshop = buildWorkshop({ isMobile });
    this.scene.add(workshop);
    this.spots = workshop.userData.spots;
    this.fixtures = workshop.userData.fixtures;

    this.car = buildCar();
    this.scene.add(this.car);

    this.cloth = new Cloth({ isMobile, reducedMotion });
    this.scene.add(this.cloth.mesh);

    this.smoke = new Smoke({ isMobile, reducedMotion });
    this.scene.add(this.smoke.points);

    this.buildPost();

    // Scroll-driven state — replaced by the shared object from main.js
    this.state = { reveal: 0, headlights: 0, smoke: 0.3, spotBoost: 0.3, camT: 0 };

    // Interaction offsets (pointer parallax + drag yaw), clamped and damped
    this.pointer = new THREE.Vector2(0, 0);
    this.pointerTarget = new THREE.Vector2(0, 0);
    this.dragYaw = 0;
    this.dragYawTarget = 0;
    this.bindInteraction();

    // Adaptive quality
    this.frameTimes = [];
    this.qualityStep = 0;

    this.resize();
  }

  buildPost() {
    // Subtle bloom on desktop only (keeps mobile fill-rate safe)
    this.composer = null;
    if (this.isMobile || this.reducedMotion) return;
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.32, 0.72, 0.86);
    this.composer.addPass(bloom);
    this.bloom = bloom;
  }

  bindInteraction() {
    this._onPointerMove = (e) => {
      if (this.reducedMotion) return;
      const x = (e.clientX / window.innerWidth) * 2 - 1;
      const y = (e.clientY / window.innerHeight) * 2 - 1;
      this.pointerTarget.set(x, y);
    };
    this._onDragStart = (e) => { this.dragging = true; this.dragStartX = e.touches ? e.touches[0].clientX : e.clientX; this.dragYawStart = this.dragYawTarget; };
    this._onDragMove = (e) => {
      if (!this.dragging) return;
      const x = e.touches ? e.touches[0].clientX : e.clientX;
      this.dragYawTarget = THREE.MathUtils.clamp(this.dragYawStart + (x - this.dragStartX) * 0.0025, -0.5, 0.5);
    };
    this._onDragEnd = () => { this.dragging = false; gsapEaseBack(this); };
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
    this.canvas.addEventListener('pointerdown', this._onDragStart, { passive: true });
    window.addEventListener('pointermove', this._onDragMove, { passive: true });
    window.addEventListener('pointerup', this._onDragEnd, { passive: true });
    // Touch: drag to orbit, but never block vertical page scroll
    this.canvas.addEventListener('touchstart', this._onDragStart, { passive: true });
    this.canvas.addEventListener('touchmove', this._onDragMove, { passive: true });
    this.canvas.addEventListener('touchend', this._onDragEnd, { passive: true });
  }

  /** Scroll-scrubbed cinematic camera (pure path fn — unit tested) */
  applyCamera(t, yaw, px, py) {
    const pose = cameraPose(t, yaw, { x: px, y: py });
    this.camera.position.copy(pose.position);
    this.camera.lookAt(pose.lookAt);
    if (Math.abs(this.camera.fov - pose.fov) > 0.01) {
      this.camera.fov = pose.fov;
      this.camera.updateProjectionMatrix();
    }
  }

  update(dt, elapsed) {
    const s = this.state;
    const t0 = performance.now();

    // ---- Cloth: real Verlet physics; reduced-motion fades the cover instead ----
    this.cloth.reveal = s.reveal;
    if (this.reducedMotion) {
      this.cloth.mesh.material.opacity = 1 - s.reveal;
      this.cloth.mesh.material.transparent = true;
      this.cloth.mesh.visible = s.reveal < 0.995;
    } else {
      this.cloth.windStrength = 0.2 + s.reveal * 1.0;
      this.cloth.step(dt, 1 + s.reveal * 1.6);
    }

    // ---- Smoke: GPU particles, opacity driven by scroll ----
    this.smoke.setTime(this.reducedMotion ? 0.5 : elapsed);
    this.smoke.setOpacity(s.smoke);

    // ---- Lights ----
    const u = this.car.userData;
    u.headlightMat.emissiveIntensity = s.headlights * 3.4;
    u.tailMat.emissiveIntensity = 0.35 + s.headlights * 0.9;
    for (const b of u.beams) b.intensity = s.headlights * 55;

    const spotLevel = 0.42 + s.spotBoost * 0.95;
    for (let i = 0; i < this.spots.length; i++) {
      const flicker = this.reducedMotion ? 1 : 1 + Math.sin(elapsed * (1.3 + i * 0.4) + i) * 0.035;
      this.spots[i].intensity = 70 * spotLevel * flicker;
      const fx = this.fixtures[i];
      fx.lens.material.emissiveIntensity = 0.6 + spotLevel * 1.6;
    }

    // ---- Interaction damping ----
    this.pointer.lerp(this.pointerTarget, 1 - Math.pow(0.001, dt));
    this.dragYaw = THREE.MathUtils.damp(this.dragYaw, this.dragYawTarget, 5, dt);
    const idle = this.reducedMotion ? 0 : Math.sin(elapsed * 0.18) * 0.035;
    this.applyCamera(s.camT, this.dragYaw + idle, this.pointer.x, this.pointer.y);

    this.composer ? this.composer.render(dt) : this.renderer.render(this.scene, this.camera);
    this.adaptQuality(performance.now() - t0);
  }

  /** Downscale pixel ratio / effects if frames get slow (adaptive quality) */
  adaptQuality(frameMs) {
    this.frameTimes.push(frameMs);
    if (this.frameTimes.length < 60) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes.length = 0;
    if (avg > 26 && this.qualityStep < 2) {
      this.qualityStep++;
      const ratios = [this.basePixelRatio, Math.max(1, this.basePixelRatio * 0.75), 1];
      this.renderer.setPixelRatio(ratios[this.qualityStep]);
      if (this.bloom) this.bloom.strength *= 0.6;
      if (this.qualityStep >= 1) {
        this.spots.forEach((sp, i) => { if (i > 0) sp.castShadow = false; });
        this.cloth.setQuality(2);
        this.smoke.setCount(Math.round(this.smoke.count * 0.6));
      }
      this.resize();
    }
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer?.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointermove', this._onDragMove);
    window.removeEventListener('pointerup', this._onDragEnd);
    this.canvas.removeEventListener('pointerdown', this._onDragStart);
    this.canvas.removeEventListener('touchstart', this._onDragStart);
    this.canvas.removeEventListener('touchmove', this._onDragMove);
    this.canvas.removeEventListener('touchend', this._onDragEnd);
    this.cloth.dispose();
    this.smoke.dispose();
    this.envRT?.dispose();
    this.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const m = o.material;
      if (m) (Array.isArray(m) ? m : [m]).forEach((mat) => {
        for (const k of Object.keys(mat)) if (mat[k] && mat[k].isTexture) mat[k].dispose();
        mat.dispose();
      });
    });
    this.composer?.dispose?.();
    this.renderer.dispose();
  }
}

/** Spring the drag offset back to centre after release */
function gsapEaseBack(scene) {
  const start = scene.dragYawTarget;
  const t0 = performance.now();
  const dur = 700;
  const tick = () => {
    const k = Math.min(1, (performance.now() - t0) / dur);
    const e = 1 - Math.pow(1 - k, 3);
    scene.dragYawTarget = start * (1 - e);
    if (k < 1) requestAnimationFrame(tick);
  };
  tick();
}
