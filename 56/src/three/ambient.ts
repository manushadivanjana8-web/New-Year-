import * as THREE from "three";
import { PALETTE, TAU, createRng } from "./utils";

const STAR_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    float tw = 0.62 + 0.38 * sin(uTime * (0.4 + aPhase * 1.5) + aPhase * 57.0);
    gl_PointSize = aSize * uPixelRatio * (0.82 + tw * 0.3);
    vColor = aColor;
    vAlpha = 0.5 + 0.5 * tw;
  }
`;

const STAR_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 p = gl_PointCoord - vec2(0.5);
    float d = length(p);
    float core = smoothstep(0.5, 0.03, d);
    float halo = smoothstep(0.5, 0.12, d);
    gl_FragColor = vec4(vColor * (0.95 * core + 0.3 * halo), vAlpha * (0.58 * core + 0.22 * halo));
    #include <colorspace_fragment>
  }
`;

const DRIFT_VERTEX = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  uniform float uTime;
  uniform float uScale;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    // These points live in world space; rise, drift, and wrap around the sky.
    vec3 p = position;
    float y = mod(position.y + uTime * aSpeed, 26.0);
    p.y = y - 1.4;
    p.x += sin(uTime * 0.28 + aPhase * 43.0 + p.z * 0.045) * 0.55;
    p.z += cos(uTime * 0.21 + aPhase * 29.0) * 0.4;
    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float edge = smoothstep(0.0, 1.8, y) * (1.0 - smoothstep(22.8, 26.0, y));
    float twinkle = 0.55 + 0.45 * sin(uTime * (0.8 + aPhase * 1.8) + aPhase * 33.0);
    gl_PointSize = max(1.0, aSize * uScale / max(1.0, -mv.z)) * (0.72 + 0.28 * edge);
    vColor = aColor;
    vAlpha = edge * (0.35 + 0.65 * twinkle);
  }
`;

const POINT_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 p = gl_PointCoord - vec2(0.5);
    float d = length(p);
    float core = smoothstep(0.5, 0.0, d);
    float glow = pow(core, 1.45);
    gl_FragColor = vec4(vColor * (0.6 + 0.65 * core), vAlpha * glow);
    #include <colorspace_fragment>
  }
`;

const RIVER_VERTEX = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;
  uniform float uTime;
  uniform float uScale;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    p.x += sin(uTime * 0.34 + aPhase * 31.0 + p.z * 0.07) * 0.32;
    p.y += cos(uTime * 0.27 + aPhase * 19.0) * 0.22;
    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float twinkle = 0.5 + 0.5 * sin(uTime * (0.7 + aPhase * 1.6) + aPhase * 67.0);
    gl_PointSize = max(1.0, aSize * uScale / max(1.0, -mv.z));
    vColor = aColor;
    vAlpha = 0.3 + 0.6 * twinkle;
  }
`;

function makePointsMaterial(vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>) {
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    fog: false,
  });
}

function starField() {
  const rng = createRng(1907);
  const count = 1350;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);

  const cold = new THREE.Color(0xcbd9ff);
  const warm = new THREE.Color(0xfff2dc);
  const gold = new THREE.Color(0xffdca6);
  const rose = new THREE.Color(0xffd0da);
  const scratch = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const y = rng.range(0.015, 1);
    const theta = rng.next() * TAU;
    const horizontal = Math.sqrt(1 - y * y);
    const radius = rng.range(220, 320);
    positions[i * 3] = Math.cos(theta) * horizontal * radius;
    positions[i * 3 + 1] = 16 + y * radius;
    positions[i * 3 + 2] = -52 + Math.sin(theta) * horizontal * radius;

    const pick = rng.next();
    if (pick < 0.5) scratch.copy(warm);
    else if (pick < 0.76) scratch.copy(cold);
    else if (pick < 0.92) scratch.copy(gold);
    else scratch.copy(rose);
    const brightness = rng.range(0.55, 1.15);
    colors[i * 3] = scratch.r * brightness;
    colors[i * 3 + 1] = scratch.g * brightness;
    colors[i * 3 + 2] = scratch.b * brightness;

    sizes[i] = 0.6 + Math.pow(rng.next(), 3.2) * 2.3;
    phases[i] = rng.next();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));

  const material = makePointsMaterial(STAR_VERTEX, STAR_FRAGMENT, {
    uTime: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = -20;
  return { points, material };
}

function emberField() {
  const rng = createRng(2718);
  const count = 760;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);

  const warmGold = new THREE.Color(PALETTE.goldBright);
  const amber = new THREE.Color(0xf2b25f);
  const cream = new THREE.Color(PALETTE.cream);
  const rose = new THREE.Color(PALETTE.rose);
  const teal = new THREE.Color(PALETTE.teal);
  const scratch = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const scatter = rng.next();
    positions[i * 3] = rng.range(-28, 28);
    positions[i * 3 + 1] = rng.range(0, 26);
    positions[i * 3 + 2] = rng.range(-128, 26);

    if (scatter < 0.46) scratch.copy(amber);
    else if (scatter < 0.8) scratch.copy(warmGold);
    else if (scatter < 0.92) scratch.copy(cream);
    else if (scatter < 0.97) scratch.copy(rose);
    else scratch.copy(teal);
    const brightness = rng.range(0.7, 1.15);
    colors[i * 3] = scratch.r * brightness;
    colors[i * 3 + 1] = scratch.g * brightness;
    colors[i * 3 + 2] = scratch.b * brightness;

    const hero = rng.next() > 0.94;
    sizes[i] = hero ? rng.range(0.16, 0.32) : rng.range(0.025, 0.095);
    phases[i] = rng.next();
    speeds[i] = rng.range(0.16, 0.5);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute("aSpeed", new THREE.BufferAttribute(speeds, 1));

  const material = makePointsMaterial(DRIFT_VERTEX, POINT_FRAGMENT, {
    uTime: { value: 0 },
    uScale: { value: 1000 },
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = -8;
  return { points, material };
}

function wishRiver() {
  const rng = createRng(311);
  const curve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-6, 2.2, 16),
      new THREE.Vector3(5.5, 3.4, 7),
      new THREE.Vector3(-2, 5.4, -5),
      new THREE.Vector3(-3.6, 8.2, -19),
      new THREE.Vector3(2.6, 5, -30),
      new THREE.Vector3(6, 8.6, -41),
      new THREE.Vector3(-2, 6, -52),
      new THREE.Vector3(-6, 9.5, -63),
      new THREE.Vector3(2, 7.4, -73),
      new THREE.Vector3(5, 9.2, -86),
      new THREE.Vector3(-2, 6.5, -99),
      new THREE.Vector3(0, 5.5, -113),
      new THREE.Vector3(0, 4, -126),
    ],
    false,
    "centripetal",
    0.5,
  );

  const count = 1100;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);

  const gold = new THREE.Color(PALETTE.goldBright);
  const amber = new THREE.Color(0xf6bd72);
  const cream = new THREE.Color(PALETTE.cream);
  const coral = new THREE.Color(PALETTE.coral);
  const scratch = new THREE.Color();
  const point = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    const t = (i + rng.next()) / count;
    curve.getPointAt(Math.min(0.9999, t), point);
    const spread = rng.range(0.08, 1);
    positions[i * 3] = point.x + rng.sign() * spread * rng.range(0.3, 1.4);
    positions[i * 3 + 1] = point.y + rng.sign() * spread * rng.range(0.2, 1.1);
    positions[i * 3 + 2] = point.z + rng.sign() * spread * rng.range(0.3, 1.6);

    const pick = rng.next();
    if (pick < 0.55) scratch.copy(amber);
    else if (pick < 0.83) scratch.copy(gold);
    else if (pick < 0.95) scratch.copy(cream);
    else scratch.copy(coral);
    const brightness = rng.range(0.65, 1.1);
    colors[i * 3] = scratch.r * brightness;
    colors[i * 3 + 1] = scratch.g * brightness;
    colors[i * 3 + 2] = scratch.b * brightness;

    sizes[i] = rng.next() > 0.9 ? rng.range(0.07, 0.16) : rng.range(0.018, 0.065);
    phases[i] = rng.next();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));

  const material = makePointsMaterial(RIVER_VERTEX, POINT_FRAGMENT, {
    uTime: { value: 0 },
    uScale: { value: 1000 },
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = -12;
  return { points, material };
}

export interface Ambient {
  update: (time: number, uScale: number) => void;
}

export function createAmbient(scene: THREE.Scene): Ambient {
  const stars = starField();
  const embers = emberField();
  const river = wishRiver();

  scene.add(stars.points, embers.points, river.points);

  return {
    update(time, uScale) {
      stars.material.uniforms.uTime.value = time;
      embers.material.uniforms.uTime.value = time;
      embers.material.uniforms.uScale.value = uScale;
      river.material.uniforms.uTime.value = time;
      river.material.uniforms.uScale.value = uScale;
    },
  };
}
