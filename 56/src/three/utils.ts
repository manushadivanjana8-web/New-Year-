import * as THREE from "three";

export const TAU = Math.PI * 2;

/** World-space z centres of the four scenes on the midnight journey. */
export const SET_Z = [0, -44, -88, -132] as const;

export const PALETTE = {
  ink: 0x050812,
  night: 0x0a1226,
  navy: 0x111d3a,
  gold: 0xe6bf7c,
  goldBright: 0xffe1a6,
  goldDeep: 0xb8863f,
  cream: 0xf6ecd8,
  coral: 0xff9272,
  rose: 0xff738f,
  teal: 0x7fe1d4,
  lilac: 0xb99cff,
} as const;

export const FIREWORK_PALETTES: number[][] = [
  [PALETTE.goldBright, PALETTE.gold, PALETTE.cream],
  [PALETTE.goldBright, PALETTE.coral, PALETTE.cream],
  [PALETTE.gold, PALETTE.coral, PALETTE.rose],
  [PALETTE.goldBright, PALETTE.teal, PALETTE.cream],
  [PALETTE.cream, PALETTE.lilac, PALETTE.gold],
  [PALETTE.goldBright, PALETTE.gold, PALETTE.rose],
];

export function createRng(seed = 1) {
  let state = seed >>> 0;
  const next = () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (min: number, max: number) => min + (max - min) * next(),
    sign: () => next() * 2 - 1,
    pick<T>(items: readonly T[]): T {
      return items[Math.min(items.length - 1, Math.floor(next() * items.length))];
    },
  };
}

export type Rng = ReturnType<typeof createRng>;

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const damp = (current: number, target: number, lambda: number, dt: number) =>
  lerp(current, target, 1 - Math.exp(-lambda * dt));

export function smoothstep(edge0: number, edge1: number, x: number) {
  const t = clamp01((x - edge0) / (edge1 - edge0 || 1e-6));
  return t * t * (3 - 2 * t);
}

/** Shortest-path interpolation between two angles. */
export function dampAngle(current: number, target: number, lambda: number, dt: number) {
  let delta = (target - current) % TAU;
  if (delta > Math.PI) delta -= TAU;
  if (delta < -Math.PI) delta += TAU;
  return current + delta * (1 - Math.exp(-lambda * dt));
}

function draw2d(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas context is unavailable");
  return { canvas, ctx };
}

function radialGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  stops: Array<[number, string]>,
) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

/** Soft circular falloff used by additive glow sprites. */
export function createGlowTexture() {
  const size = 256;
  const { canvas, ctx } = draw2d(size, size);
  radialGlow(ctx, size / 2, size / 2, size / 2, [
    [0, "rgba(255,255,255,1)"],
    [0.12, "rgba(255,255,255,0.92)"],
    [0.3, "rgba(255,255,255,0.38)"],
    [0.58, "rgba(255,255,255,0.1)"],
    [1, "rgba(255,255,255,0)"],
  ]);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Soft-edged halo behind brighter objects. */
export function createHaloTexture() {
  const size = 256;
  const { canvas, ctx } = draw2d(size, size);
  radialGlow(ctx, size / 2, size / 2, size / 2, [
    [0, "rgba(255,255,255,0.55)"],
    [0.35, "rgba(255,255,255,0.22)"],
    [0.7, "rgba(255,255,255,0.055)"],
    [1, "rgba(255,255,255,0)"],
  ]);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A full moon painted once and billboarded into the sky. */
export function createMoonTexture() {
  const size = 1024;
  const { canvas, ctx } = draw2d(size, size);
  const c = size / 2;

  radialGlow(ctx, c, c, c, [
    [0, "rgba(255,236,199,0.34)"],
    [0.26, "rgba(255,226,180,0.22)"],
    [0.42, "rgba(255,214,160,0.08)"],
    [0.72, "rgba(255,214,160,0.02)"],
    [1, "rgba(255,214,160,0)"],
  ]);

  const r = size * 0.235;
  const disc = ctx.createRadialGradient(c - r * 0.28, c - r * 0.3, r * 0.08, c, c, r);
  disc.addColorStop(0, "#fffaf0");
  disc.addColorStop(0.55, "#f6e6c8");
  disc.addColorStop(0.9, "#e5cda4");
  disc.addColorStop(1, "rgba(229,205,164,0.65)");
  ctx.beginPath();
  ctx.arc(c, c, r, 0, TAU);
  ctx.fillStyle = disc;
  ctx.fill();

  // A few soft mare shapes so the moon feels tactile rather than like a flat icon.
  ctx.save();
  ctx.beginPath();
  ctx.arc(c, c, r, 0, TAU);
  ctx.clip();
  radialGlow(ctx, c - r * 0.32, c - r * 0.1, r * 0.36, [
    [0, "rgba(180,150,112,0.24)"],
    [1, "rgba(180,150,112,0)"],
  ]);
  radialGlow(ctx, c + r * 0.25, c + r * 0.24, r * 0.42, [
    [0, "rgba(170,138,102,0.22)"],
    [1, "rgba(170,138,102,0)"],
  ]);
  radialGlow(ctx, c + r * 0.12, c - r * 0.42, r * 0.22, [
    [0, "rgba(190,160,124,0.18)"],
    [1, "rgba(190,160,124,0)"],
  ]);
  // Crescent-like highlight on the upper left.
  radialGlow(ctx, c - r * 0.24, c - r * 0.3, r * 0.95, [
    [0, "rgba(255,255,245,0.3)"],
    [0.5, "rgba(255,255,245,0.06)"],
    [1, "rgba(255,255,245,0)"],
  ]);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Radial alpha map that melts the edge of a floor disc into the night. */
export function createRadialFadeTexture() {
  const size = 256;
  const { canvas, ctx } = draw2d(size, size);
  // Brightness encodes opacity: alpha maps sample the green channel, so this
  // canvas stays fully opaque and fades from white at the centre to black.
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.46, "#ffffff");
  g.addColorStop(0.72, "#9c9c9c");
  g.addColorStop(0.9, "#2b2b2b");
  g.addColorStop(1, "#000000");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
}

/** Alias so scene builders can paint their own textures without duplicating boilerplate. */
export const createCanvas2D = draw2d;

/** A hand-painted equirectangular studio: midnight blues, ember horizon, gold flashes. */
export function createEnvironment(renderer: THREE.WebGLRenderer) {
  const { canvas, ctx } = draw2d(1024, 512);
  const sky = ctx.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, "#070d1d");
  sky.addColorStop(0.36, "#15213f");
  sky.addColorStop(0.58, "#3b2d49");
  sky.addColorStop(0.72, "#6a4438");
  sky.addColorStop(0.86, "#1c1622");
  sky.addColorStop(1, "#080a12");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1024, 512);

  radialGlow(ctx, 140, 330, 310, [
    [0, "rgba(255,221,165,0.98)"],
    [0.22, "rgba(255,186,112,0.72)"],
    [0.6, "rgba(214,112,72,0.2)"],
    [1, "rgba(214,112,72,0)"],
  ]);
  radialGlow(ctx, 560, 350, 380, [
    [0, "rgba(255,164,108,0.42)"],
    [0.5, "rgba(214,96,110,0.16)"],
    [1, "rgba(214,96,110,0)"],
  ]);
  radialGlow(ctx, 875, 355, 260, [
    [0, "rgba(255,146,142,0.5)"],
    [0.5, "rgba(160,92,160,0.15)"],
    [1, "rgba(160,92,160,0)"],
  ]);
  radialGlow(ctx, 250, 80, 330, [
    [0, "rgba(126,158,255,0.5)"],
    [0.5, "rgba(70,100,200,0.16)"],
    [1, "rgba(70,100,200,0)"],
  ]);
  radialGlow(ctx, 720, 60, 280, [
    [0, "rgba(170,156,255,0.3)"],
    [1, "rgba(170,156,255,0)"],
  ]);

  // Small hard highlights give polished metal something crisp to reflect.
  radialGlow(ctx, 160, 318, 28, [
    [0, "rgba(255,250,235,1)"],
    [0.4, "rgba(255,238,205,0.7)"],
    [1, "rgba(255,238,205,0)"],
  ]);
  radialGlow(ctx, 855, 328, 22, [
    [0, "rgba(255,240,220,0.95)"],
    [0.45, "rgba(255,220,190,0.55)"],
    [1, "rgba(255,220,190,0)"],
  ]);
  radialGlow(ctx, 430, 298, 16, [
    [0, "rgba(255,245,224,0.85)"],
    [1, "rgba(255,245,224,0)"],
  ]);

  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const target = pmrem.fromEquirectangular(texture);
  texture.dispose();
  pmrem.dispose();

  return { texture: target.texture, target };
}

export function createGoldMaterial(overrides: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({
    color: PALETTE.gold,
    metalness: 1,
    roughness: 0.22,
    envMapIntensity: 1.25,
    emissive: new THREE.Color(0x2a1a08),
    emissiveIntensity: 0.3,
    ...overrides,
  });
}

export function createDarkMetal(overrides: THREE.MeshPhysicalMaterialParameters = {}) {
  return new THREE.MeshPhysicalMaterial({
    color: 0x0b1428,
    metalness: 0.85,
    roughness: 0.3,
    clearcoat: 0.7,
    clearcoatRoughness: 0.3,
    envMapIntensity: 1.1,
    ...overrides,
  });
}

/** Big soft sprite used for light bloom (real bloom is faked additively). */
export function createGlowSprite(
  texture: THREE.Texture,
  color: number,
  opacity: number,
  scaleX: number,
  scaleY = scaleX,
) {
  const material = new THREE.SpriteMaterial({
    map: texture,
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(scaleX, scaleY, 1);
  return sprite;
}
