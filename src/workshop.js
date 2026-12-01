import * as THREE from 'three';

/**
 * Workshop environment built from primitives — no external GLB/HDR downloads.
 * Placeholder geometry, clearly identified in docs/ASSET_MANIFEST.md.
 * Renderer-independent so it can be unit-tested headlessly.
 */
export function buildWorkshop({ isMobile = false } = {}) {
  const root = new THREE.Group();
  root.name = 'workshop';

  // ---- Glossy floor ----
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 24),
    new THREE.MeshStandardMaterial({ color: 0x0e0e10, metalness: 0.9, roughness: 0.28, envMapIntensity: 0.85 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  // ---- Painted bay lines ----
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xd4a017, transparent: true, opacity: 0.3 });
  for (const z of [-2.3, 2.3]) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(13, 0.05), lineMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, 0.012, z);
    root.add(line);
  }

  // ---- Back wall + columns ----
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x131315, roughness: 0.92, metalness: 0.1 });
  const wall = new THREE.Mesh(new THREE.BoxGeometry(34, 7, 0.4), wallMat);
  wall.position.set(0, 3.5, -7);
  wall.receiveShadow = true;
  root.add(wall);
  for (const x of [-8, -4, 4, 8]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7, 0.5), wallMat);
    pillar.position.set(x, 3.5, -6.8);
    root.add(pillar);
  }

  // ---- Tool chest with metallic accent ----
  const chestMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1d, metalness: 0.7, roughness: 0.42 });
  const chest = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 0.7), chestMat);
  chest.position.set(-4.6, 0.5, -3.4);
  chest.castShadow = true; chest.receiveShadow = true;
  root.add(chest);
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(1.52, 0.06, 0.72),
    new THREE.MeshStandardMaterial({ color: 0xd4a017, metalness: 0.9, roughness: 0.3 })
  );
  stripe.position.set(-4.6, 0.75, -3.4);
  root.add(stripe);

  // ---- Hydraulic lift (placeholder posts + beam) ----
  const postMat = new THREE.MeshStandardMaterial({ color: 0x222225, metalness: 0.75, roughness: 0.45 });
  const liftPosts = [];
  for (const x of [-3.0, 3.0]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.8, 0.26), postMat);
    post.position.set(x, 1.4, -3.0);
    post.castShadow = true;
    root.add(post);
    liftPosts.push(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.14, 0.2), postMat);
  beam.position.set(0, 2.8, -3.0);
  root.add(beam);

  // ---- Overhead spot rig (3 lamps, shadow-casting, animated) ----
  const spots = [];
  const fixtures = [];
  const fixtureMat = new THREE.MeshStandardMaterial({ color: 0x1c1c1e, metalness: 0.85, roughness: 0.38 });
  const emissiveMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xfff1d6, emissiveIntensity: 1.4 });
  const shadowSize = isMobile ? 512 : 1024;
  for (const [x, y, z] of [[-4.2, 5.4, 0.4], [0, 5.6, 0], [4.2, 5.4, 0.4]]) {
    const s = new THREE.SpotLight(0xfff1d6, 70, 24, 0.6, 0.75, 1.5);
    s.position.set(x, y, z);
    s.target.position.set(x * 0.35, 0, 0);
    s.castShadow = true;
    s.shadow.mapSize.set(shadowSize, shadowSize);
    s.shadow.bias = -0.0006;
    s.shadow.camera.near = 1;
    s.shadow.camera.far = 16;
    root.add(s, s.target);
    spots.push(s);

    const fixture = new THREE.Group();
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.34, 18), fixtureMat);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.19, 18), emissiveMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.y = -0.175;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 8), fixtureMat);
    arm.position.y = 0.45;
    fixture.add(housing, lens, arm);
    fixture.position.set(x, y, z);
    fixture.lookAt(x * 0.35, 0, 0);
    fixture.rotateX(Math.PI / 2);
    root.add(fixture);
    fixtures.push({ fixture, lens, baseY: y });
  }

  // ---- Cool rim + warm fill + ambient ----
  const rim = new THREE.DirectionalLight(0x8fb4ff, 0.55);
  rim.position.set(-7, 4.5, -5);
  root.add(rim);
  const rim2 = new THREE.DirectionalLight(0xffd9a0, 0.28);
  rim2.position.set(6, 2.5, 5);
  root.add(rim2);
  root.add(new THREE.AmbientLight(0x404048, 0.4));

  root.userData = { spots, fixtures, liftPosts, floor };
  return root;
}
