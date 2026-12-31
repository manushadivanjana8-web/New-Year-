import * as THREE from "three";

export interface LanternRig {
  group: THREE.Group;
  paper: THREE.MeshStandardMaterial;
  glow: THREE.Sprite;
  seed: number;
}

/**
 * A small paper sky lantern: a lathe-turned body, dark bamboo rim, bright flame,
 * and an additive halo to help it read against the night.
 */
export function createLantern(glowTexture: THREE.Texture): LanternRig {
  const group = new THREE.Group();

  const profile = [
    new THREE.Vector2(0.46, 0),
    new THREE.Vector2(0.62, 0.12),
    new THREE.Vector2(0.71, 0.5),
    new THREE.Vector2(0.73, 1.02),
    new THREE.Vector2(0.67, 1.52),
    new THREE.Vector2(0.52, 1.96),
    new THREE.Vector2(0.3, 2.22),
    new THREE.Vector2(0.12, 2.34),
    new THREE.Vector2(0.025, 2.38),
  ];
  const bodyGeo = new THREE.LatheGeometry(profile, 24);
  const paper = new THREE.MeshStandardMaterial({
    color: 0xffc987,
    emissive: new THREE.Color(0xff9a48),
    emissiveIntensity: 1.2,
    roughness: 0.74,
    metalness: 0.0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.4,
  });
  const body = new THREE.Mesh(bodyGeo, paper);
  group.add(body);

  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x3a2516,
    roughness: 0.55,
    metalness: 0.65,
    envMapIntensity: 0.8,
  });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.475, 0.03, 8, 32), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.01;
  group.add(rim);

  // Two crossed bamboo sticks across the open bottom.
  const stickGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.94, 5);
  const stickA = new THREE.Mesh(stickGeo, rimMat);
  stickA.rotation.z = Math.PI / 2;
  stickA.position.y = 0.015;
  group.add(stickA);
  const stickB = stickA.clone();
  stickB.rotation.y = Math.PI / 2;
  group.add(stickB);

  const flame = new THREE.Mesh(
    new THREE.SphereGeometry(0.115, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xfff1cf, toneMapped: false, fog: false }),
  );
  flame.position.y = 0.26;
  group.add(flame);

  const glowMat = new THREE.SpriteMaterial({
    map: glowTexture,
    color: 0xffb35f,
    transparent: true,
    opacity: 0.32,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
    fog: false,
  });
  const glow = new THREE.Sprite(glowMat);
  glow.scale.set(2.9, 2.9, 1);
  glow.position.y = 1.12;
  glow.renderOrder = 3;
  group.add(glow);

  return { group, paper, glow, seed: 0 };
}
