import * as THREE from "three";
import { createLantern } from "../lantern";
import type { SetContext, WorldSet } from "../types";
import {
  PALETTE,
  TAU,
  createCanvas2D,
  createDarkMetal,
  createGlowSprite,
  createGlowTexture,
  createGoldMaterial,
  createHaloTexture,
  createRadialFadeTexture,
  createRng,
  smoothstep,
} from "../utils";

const PORTAL_Y = 5.4;
const PORTAL_RADIUS = 5.0;

const SPARKLE_VERTEX = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;
  uniform float uTime;
  uniform float uScale;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 0.52 + 0.48 * sin(uTime * (0.55 + aPhase * 1.7) + aPhase * 47.0);
    gl_PointSize = max(1.0, aSize * uScale / max(1.0, -mv.z)) * (0.72 + 0.28 * tw);
    vColor = aColor;
    vAlpha = 0.3 + 0.65 * tw;
  }
`;

const SPARKLE_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 p = gl_PointCoord - vec2(0.5);
    float d = length(p);
    float core = smoothstep(0.5, 0.0, d);
    float glow = pow(core, 1.5);
    gl_FragColor = vec4(vColor * (0.6 + 0.7 * core), vAlpha * glow);
    #include <colorspace_fragment>
  }
`;

function createOrbTexture() {
  const { canvas, ctx } = createCanvas2D(256, 256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "#fff9ec");
  g.addColorStop(0.3, "#ffeac7");
  g.addColorStop(0.58, "#ffc98c");
  g.addColorStop(0.84, "#ff9e68");
  g.addColorStop(1, "#e97b58");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  ctx.globalAlpha = 0.16;
  ctx.fillStyle = "#fff5dd";
  ctx.beginPath();
  ctx.ellipse(128, 82, 92, 15, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(150, 132, 70, 11, 0.12, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#ff8a5e";
  ctx.beginPath();
  ctx.ellipse(110, 186, 100, 16, -0.08, 0, TAU);
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function mesh(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material | THREE.Material[],
  x = 0,
  y = 0,
  z = 0,
) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

interface DriftingLantern {
  rig: ReturnType<typeof createLantern>;
  initH: number;
  speed: number;
  baseX: number;
  baseZ: number;
  size: number;
  seed: number;
}

export function createFinaleSet(): WorldSet {
  const group = new THREE.Group();
  const rng = createRng(404);
  const glowTexture = createGlowTexture();
  const haloTexture = createHaloTexture();
  const fadeTexture = createRadialFadeTexture();

  const gold = createGoldMaterial({ color: 0xebc380, roughness: 0.18, emissiveIntensity: 0.4 });
  const darkGold = createGoldMaterial({ color: 0xa47b47, roughness: 0.3, emissiveIntensity: 0.2 });
  const stageMetal = createDarkMetal({ color: 0x0a1224, roughness: 0.25, clearcoat: 0.9 });
  const lineMaterial = new THREE.MeshBasicMaterial({
    color: PALETTE.goldBright,
    transparent: true,
    opacity: 0.26,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });

  // ----- floor and dais -----
  const floorMaterial = new THREE.MeshStandardMaterial({
    color: 0x070f1d,
    metalness: 0.86,
    roughness: 0.2,
    envMapIntensity: 1.45,
    transparent: true,
    alphaMap: fadeTexture,
    depthWrite: false,
  });
  const floor = mesh(group, new THREE.CircleGeometry(16.2, 96), floorMaterial, 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  floor.renderOrder = -3;

  mesh(group, new THREE.CylinderGeometry(6.05, 6.22, 0.16, 96), stageMetal, 0, 0.08, 0);
  const daisTopMaterial = new THREE.MeshStandardMaterial({
    color: 0x080f1d,
    metalness: 0.9,
    roughness: 0.18,
    envMapIntensity: 1.5,
  });
  const daisTop = mesh(group, new THREE.CircleGeometry(6.04, 96), daisTopMaterial, 0, 0.164, 0);
  daisTop.rotation.x = -Math.PI / 2;
  mesh(group, new THREE.TorusGeometry(6.08, 0.04, 10, 150), gold, 0, 0.172, 0).rotation.x = Math.PI / 2;
  mesh(group, new THREE.TorusGeometry(5.2, 0.018, 6, 140), lineMaterial, 0, 0.176, 0).rotation.x = Math.PI / 2;
  mesh(group, new THREE.TorusGeometry(2.2, 0.014, 6, 120), lineMaterial, 0, 0.176, 0).rotation.x = Math.PI / 2;

  // ----- the threshold ring -----
  mesh(group, new THREE.TorusGeometry(PORTAL_RADIUS, 0.17, 26, 200), gold, 0, PORTAL_Y, 0);
  mesh(group, new THREE.TorusGeometry(PORTAL_RADIUS - 0.43, 0.045, 10, 180), gold, 0, PORTAL_Y, 0.1);
  mesh(group, new THREE.TorusGeometry(PORTAL_RADIUS + 0.34, 0.06, 12, 180), darkGold, 0, PORTAL_Y, -0.46);

  // Little raised studs turn the ring into a piece of jewellery.
  for (let i = 0; i < 20; i++) {
    const angle = (i / 20) * TAU;
    const stud = mesh(
      group,
      new THREE.BoxGeometry(0.07, 0.24, 0.075),
      gold,
      Math.sin(angle) * PORTAL_RADIUS,
      PORTAL_Y + Math.cos(angle) * PORTAL_RADIUS,
      0.165,
    );
    stud.rotation.z = -angle;
  }

  // Warm light spilling out behind the portal.
  const backHalo = createGlowSprite(haloTexture, 0xff9e67, 0.26, 30, 24);
  backHalo.position.set(0, PORTAL_Y + 0.2, -3.2);
  group.add(backHalo);

  const ringHalo = createGlowSprite(glowTexture, 0xffb172, 0.2, 18, 18);
  ringHalo.position.set(0, PORTAL_Y, -1.2);
  group.add(ringHalo);

  // ----- the new-light orb -----
  const orbGroup = new THREE.Group();
  orbGroup.position.set(0, PORTAL_Y, 0.05);
  group.add(orbGroup);

  const orbMaterial = new THREE.MeshBasicMaterial({
    map: createOrbTexture(),
    toneMapped: false,
    fog: false,
  });
  const orb = mesh(orbGroup, new THREE.SphereGeometry(2.05, 64, 40), orbMaterial, 0, 0, 0);
  orb.renderOrder = 1;

  const orbHalo = createGlowSprite(haloTexture, 0xffb070, 0.62, 10.5, 10.5);
  orbHalo.position.set(0, 0, -0.1);
  orbGroup.add(orbHalo);
  const orbBloom = createGlowSprite(glowTexture, 0xffa25f, 0.42, 8.2, 8.2);
  orbBloom.position.set(0, 0, 0.1);
  orbGroup.add(orbBloom);

  // Two slim tilted orbits inside the portal.
  const orbitA = new THREE.Group();
  orbitA.position.set(0, PORTAL_Y, 0.35);
  group.add(orbitA);
  const orbitRingA = mesh(orbitA, new THREE.TorusGeometry(3.15, 0.013, 6, 160), lineMaterial);
  orbitRingA.rotation.set(1.18, 0.25, 0);
  const orbitBeadA = createGlowSprite(glowTexture, 0xffe5b8, 0.85, 0.46);
  orbitBeadA.position.set(3.15 * Math.cos(0.7), 3.15 * Math.sin(0.7), 0);
  orbitRingA.add(orbitBeadA);

  const orbitB = new THREE.Group();
  orbitB.position.set(0, PORTAL_Y, 0.45);
  group.add(orbitB);
  const orbitRingB = mesh(orbitB, new THREE.TorusGeometry(3.65, 0.01, 6, 160), lineMaterial);
  orbitRingB.rotation.set(1.32, 0, -0.5);
  const orbitBeadB = createGlowSprite(glowTexture, 0xffc895, 0.7, 0.34);
  orbitBeadB.position.set(3.65 * Math.cos(2.4), 3.65 * Math.sin(2.4), 0);
  orbitRingB.add(orbitBeadB);

  // ----- sparkle halo orbiting the portal -----
  const count = 300;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const swatches = [
    new THREE.Color(PALETTE.goldBright),
    new THREE.Color(PALETTE.gold),
    new THREE.Color(PALETTE.cream),
    new THREE.Color(PALETTE.coral),
    new THREE.Color(PALETTE.teal),
  ];
  const scratch = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const angle = rng.next() * TAU;
    const radius = rng.range(2.7, 8.2);
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = rng.range(-4.0, 5.4);
    positions[i * 3 + 2] = Math.sin(angle) * radius * 0.7;
    const pick = rng.next();
    scratch.copy(pick < 0.45 ? swatches[0] : pick < 0.7 ? swatches[1] : pick < 0.85 ? swatches[2] : pick < 0.94 ? swatches[3] : swatches[4]);
    const brightness = rng.range(0.7, 1.1);
    colors[i * 3] = scratch.r * brightness;
    colors[i * 3 + 1] = scratch.g * brightness;
    colors[i * 3 + 2] = scratch.b * brightness;
    sizes[i] = rng.next() > 0.92 ? rng.range(0.1, 0.2) : rng.range(0.03, 0.085);
    phases[i] = rng.next();
  }
  const sparkleGeo = new THREE.BufferGeometry();
  sparkleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  sparkleGeo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  sparkleGeo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  sparkleGeo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
  const sparkleMaterial = new THREE.ShaderMaterial({
    vertexShader: SPARKLE_VERTEX,
    fragmentShader: SPARKLE_FRAGMENT,
    uniforms: { uTime: { value: 0 }, uScale: { value: 1000 } },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    fog: false,
  });
  const sparkles = new THREE.Points(sparkleGeo, sparkleMaterial);
  sparkles.position.set(0, PORTAL_Y, 0);
  sparkles.frustumCulled = false;
  sparkles.renderOrder = 4;
  group.add(sparkles);

  // ----- a handful of lanterns, keeping the gesture going -----
  const lanterns: DriftingLantern[] = [];
  const lanternGroup = new THREE.Group();
  group.add(lanternGroup);
  const lanternSpots: Array<[number, number, number]> = [
    [-6.4, 3.2, 1.6],
    [6.5, 2.4, 2.2],
    [-7.6, 8.4, -1.6],
    [7.4, 7.2, -2.2],
    [4.0, 10.0, -2.8],
    [-3.6, 5.0, 3.0],
    [1.6, 11.6, -3.0],
    [-8.6, 1.4, 0.2],
  ];
  for (const [x, y, z] of lanternSpots) {
    const rig = createLantern(glowTexture);
    const seed = rng.next() * TAU;
    rig.seed = seed;
    rig.group.scale.setScalar(0.001);
    lanternGroup.add(rig.group);
    lanterns.push({ rig, initH: y, speed: rng.range(0.14, 0.24), baseX: x, baseZ: z, size: rng.range(0.4, 0.6), seed });
  }

  // ----- lighting -----
  const keyLight = new THREE.PointLight(0xffc18c, 76, 36, 2);
  keyLight.position.set(0, 6.2, 5.6);
  group.add(keyLight);

  const orbLight = new THREE.PointLight(0xffb172, 30, 20, 2);
  orbLight.position.set(0, PORTAL_Y + 0.2, 2.2);
  group.add(orbLight);

  return {
    group,
    update({ time, progress, wish, uScale }: SetContext) {
      // The orb breathes upward as the story reaches its final page.
      const rise = smoothstep(0.86, 1, progress) * 0.22;
      orbGroup.position.y = PORTAL_Y - 0.24 + rise + Math.sin(time * 0.24) * 0.1;
      orbGroup.scale.setScalar(1 + wish * 0.05 + Math.sin(time * 0.5) * 0.006);

      orbHalo.material.opacity = 0.56 + Math.sin(time * 0.52) * 0.04 + wish * 0.28;
      orbBloom.material.opacity = 0.38 + Math.sin(time * 0.71 + 0.8) * 0.035 + wish * 0.22;
      backHalo.material.opacity = 0.24 + Math.sin(time * 0.36 + 1.6) * 0.022 + wish * 0.14;
      ringHalo.material.opacity = 0.18 + Math.sin(time * 0.45 + 0.4) * 0.022 + wish * 0.12;
      lineMaterial.opacity = 0.24 + Math.sin(time * 0.75) * 0.035 + wish * 0.14;

      orbitA.rotation.y = time * 0.055 + 0.4;
      orbitB.rotation.y = -time * 0.041 + 2.0;
      orbitB.rotation.x = Math.sin(time * 0.13) * 0.06;
      orbitA.rotation.x = Math.cos(time * 0.17) * 0.045;
      orbitBeadA.scale.setScalar(0.46 + Math.sin(time * 1.25) * 0.06);
      orbitBeadB.scale.setScalar(0.34 + Math.sin(time * 1.05 + 1.4) * 0.045);

      sparkles.rotation.y = time * 0.038;
      sparkleMaterial.uniforms.uTime.value = time;
      sparkleMaterial.uniforms.uScale.value = uScale;

      keyLight.intensity = 76 * (1 + Math.sin(time * 1.9) * 0.035 + wish * 0.32);
      orbLight.intensity = 30 * (1 + Math.sin(time * 2.6 + 0.5) * 0.05 + wish * 0.75);

      for (const item of lanterns) {
        const local = (((item.initH - 1.1 + item.speed * time) % 9.8) + 9.8) % 9.8;
        const y = 1.1 + local;
        const visibility = smoothstep(0, 1.5, local) * (1 - smoothstep(8.2, 9.8, local));
        item.rig.group.position.set(
          item.baseX + Math.sin(time * 0.21 + item.seed) * 0.4,
          y,
          item.baseZ + Math.cos(time * 0.17 + item.seed * 1.6) * 0.3,
        );
        item.rig.group.scale.setScalar(Math.max(0.0001, item.size * visibility));
        item.rig.group.visible = visibility > 0.001;
        item.rig.group.rotation.set(
          Math.cos(time * 0.22 + item.seed) * 0.03,
          time * 0.04 + item.seed,
          Math.sin(time * 0.28 + item.seed) * 0.035,
        );
        const flicker = Math.sin(time * 4.1 + item.seed * 2.7) * 0.08;
        item.rig.paper.emissiveIntensity = 1.12 + flicker;
        item.rig.glow.material.opacity = 0.26 + flicker * 0.3;
      }
    },
  };
}
