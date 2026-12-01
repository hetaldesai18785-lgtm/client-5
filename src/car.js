import * as THREE from 'three';

/**
 * Procedural placeholder sports car (PBR materials).
 * Replace with a licensed GLB at /assets/car.glb — see docs/ASSET_MANIFEST.md.
 * Built from primitives so the site works with zero external assets.
 */
export function buildCar() {
  const car = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color: 0x1a1d22, metalness: 0.85, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 1.4 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x0d1216, metalness: 0.1, roughness: 0.05, transmission: 0.4, transparent: true, opacity: 0.92, envMapIntensity: 1.6 });
  const darkTrim = new THREE.MeshStandardMaterial({ color: 0x111111, metalness: 0.6, roughness: 0.5 });
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xc8c8c8, metalness: 1, roughness: 0.25 });

  // Lower body — sculpted via scaled boxes + beveled look
  const body = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.55, 1.9, 4, 1, 2), paint);
  body.position.y = 0.55; body.castShadow = true; body.receiveShadow = true;
  car.add(body);

  // Nose taper (front = +X)
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.4, 1.7), paint);
  nose.position.set(2.45, 0.5, 0); nose.rotation.z = -0.08; nose.castShadow = true;
  car.add(nose);

  // Cabin / greenhouse
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.5, 1.6), glass);
  cabin.position.set(-0.25, 1.05, 0); cabin.castShadow = true;
  car.add(cabin);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 1.5), paint);
  roof.position.set(-0.25, 1.32, 0); car.add(roof);

  // Spoiler
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.06, 1.7), darkTrim);
  spoiler.position.set(-2.25, 1.0, 0); car.add(spoiler);
  const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.35, 1.2), darkTrim);
  strut.position.set(-2.2, 0.8, 0); car.add(strut);

  // Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 28);
  wheelGeo.rotateX(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.3, 12);
  rimGeo.rotateX(Math.PI / 2);
  const wheelPos = [[1.5, 0.36, 0.95], [1.5, 0.36, -0.95], [-1.5, 0.36, 0.95], [-1.5, 0.36, -0.95]];
  const wheels = [];
  for (const [x, y, z] of wheelPos) {
    const w = new THREE.Group();
    const t = new THREE.Mesh(wheelGeo, tyreMat); t.castShadow = true;
    const r = new THREE.Mesh(rimGeo, rimMat);
    w.add(t, r); w.position.set(x, y, z);
    car.add(w); wheels.push(w);
  }

  // Headlights (emissive, animated by scroll timeline)
  const lightMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xfff6cc, emissiveIntensity: 0, roughness: 0.2, metalness: 0.4 });
  const hlGeo = new THREE.BoxGeometry(0.12, 0.14, 0.5);
  const hlL = new THREE.Mesh(hlGeo, lightMat); hlL.position.set(2.85, 0.62, 0.55);
  const hlR = new THREE.Mesh(hlGeo, lightMat); hlR.position.set(2.85, 0.62, -0.55);
  car.add(hlL, hlR);

  // Taillight bar
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff2222, emissiveIntensity: 0.6 });
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 1.6), tailMat);
  tail.position.set(-2.22, 0.68, 0); car.add(tail);

  // Headlight spotlights (off until scroll activates)
  const beams = [];
  for (const z of [0.55, -0.55]) {
    const s = new THREE.SpotLight(0xfff2c0, 0, 18, 0.5, 0.6, 1.2);
    s.position.set(2.9, 0.62, z);
    s.target.position.set(10, 0.1, z * 1.4);
    car.add(s, s.target); beams.push(s);
  }

  car.userData = { wheels, headlightMat: lightMat, beams, tailMat };
  return car;
}
