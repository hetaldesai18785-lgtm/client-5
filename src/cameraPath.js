import * as THREE from 'three';

/**
 * Cinematic camera path, scrubbed by scroll progress t ∈ [0,1].
 *  0.00 low-angle silhouette  →  0.33 front three-quarter  →  0.66 side profile  →  1.00 wide workshop view
 * `yaw` orbits the rig around the car (drag interaction), `pointer` adds subtle parallax.
 * Pure function so the choreography can be unit-tested without a GPU.
 */
const KEYS = [
  { p: [-7.0, 0.85, 4.6], l: [-0.4, 0.75, 0], fov: 42 },
  { p: [5.2, 1.35, 3.6], l: [0.6, 0.72, 0], fov: 40 },
  { p: [0.6, 1.5, 6.6], l: [0, 0.8, 0], fov: 44 },
  { p: [9.0, 3.4, 8.0], l: [0, 0.6, -0.5], fov: 46 },
];

export function cameraPose(t, yaw = 0, pointer = { x: 0, y: 0 }) {
  const clamped = THREE.MathUtils.clamp(Number.isFinite(t) ? t : 0, 0, 1);
  const scaled = clamped * (KEYS.length - 1);
  const seg = Math.min(Math.floor(scaled), KEYS.length - 2);
  const f = THREE.MathUtils.smoothstep(scaled - seg, 0, 1);
  const a = KEYS[seg];
  const b = KEYS[seg + 1];
  const lerp = (u, v) => THREE.MathUtils.lerp(u, v, f);

  const baseX = lerp(a.p[0], b.p[0]);
  const baseZ = lerp(a.p[2], b.p[2]);
  const radius = Math.hypot(baseX, baseZ);
  const angle = Math.atan2(baseZ, baseX) + yaw;

  return {
    position: new THREE.Vector3(
      Math.cos(angle) * radius + pointer.x * 0.35,
      Math.max(0.35, lerp(a.p[1], b.p[1]) - pointer.y * 0.25),
      Math.sin(angle) * radius + pointer.x * 0.35
    ),
    lookAt: new THREE.Vector3(lerp(a.l[0], b.l[0]), lerp(a.l[1], b.l[1]), lerp(a.l[2], b.l[2])),
    fov: lerp(a.fov, b.fov),
    segment: seg,
  };
}

export const CAMERA_KEYS = KEYS;
