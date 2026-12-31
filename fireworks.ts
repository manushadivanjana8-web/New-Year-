import * as THREE from "three";
import { PALETTE, clamp01, createRng, smoothstep } from "./utils";

const MAX = 4400;

const POINTS_VERTEX = /* glsl */ `
  attribute vec3 aColor;
  attribute float aAlpha;
  attribute float aSize;
  uniform float uScale;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uScale / max(1.0, -mv.z);
    vColor = aColor;
    vAlpha = aAlpha;
  }
`;

const POINTS_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 p = gl_PointCoord - vec2(0.5);
    float d = length(p);
    float core = smoothstep(0.5, 0.0, d);
    float glow = pow(core, 1.4);
    gl_FragColor = vec4(vColor * (0.62 + 0.95 * core), vAlpha * glow);
    #include <colorspace_fragment>
  }
`;

export type BurstDirection = "sphere" | "ring" | "cone";

export interface BurstOptions {
  origin: THREE.Vector3;
  palette?: number[];
  count?: number;
  power?: number;
  life?: [number, number];
  size?: [number, number];
  gravity?: number;
  drag?: number;
  trail?: number;
  direction?: BurstDirection;
  normal?: THREE.Vector3;
  spread?: number;
  upBias?: number;
  droop?: number;
  flash?: boolean;
}

/**
 * A single pooled particle system for every firework, fountain, and wish.
 * Heads are additive point sprites; tails are additive line segments.
 */
export class FireworkSystem {
  private readonly points: THREE.Points;
  private readonly lines: THREE.LineSegments;
  private readonly pointMaterial: THREE.ShaderMaterial;

  private readonly pos = new Float32Array(MAX * 3);
  private readonly vel = new Float32Array(MAX * 3);
  private readonly age = new Float32Array(MAX);
  private readonly maxLife = new Float32Array(MAX);
  private readonly gravity = new Float32Array(MAX);
  private readonly drag = new Float32Array(MAX);
  private readonly trailLen = new Float32Array(MAX);
  private readonly baseColor = new Float32Array(MAX * 3);
  private readonly alive = new Uint8Array(MAX);

  private readonly headPos = new Float32Array(MAX * 3);
  private readonly headColor = new Float32Array(MAX * 3);
  private readonly headAlpha = new Float32Array(MAX);
  private readonly headSize = new Float32Array(MAX);

  private readonly tailPos = new Float32Array(MAX * 6);
  private readonly tailColor = new Float32Array(MAX * 6);

  private readonly headPosAttr: THREE.BufferAttribute;
  private readonly headColorAttr: THREE.BufferAttribute;
  private readonly headAlphaAttr: THREE.BufferAttribute;
  private readonly headSizeAttr: THREE.BufferAttribute;
  private readonly tailPosAttr: THREE.BufferAttribute;
  private readonly tailColorAttr: THREE.BufferAttribute;

  private readonly rng = createRng(0x5eedc0de);
  private readonly scratchColor = new THREE.Color();
  private readonly white = new THREE.Color(0xfff6e8);
  private cursor = 0;
  private wasActive = false;

  constructor(scene: THREE.Scene) {
    // ----- glowing heads -----
    const headGeo = new THREE.BufferGeometry();
    this.headPosAttr = new THREE.BufferAttribute(this.headPos, 3).setUsage(THREE.DynamicDrawUsage);
    this.headColorAttr = new THREE.BufferAttribute(this.headColor, 3).setUsage(THREE.DynamicDrawUsage);
    this.headAlphaAttr = new THREE.BufferAttribute(this.headAlpha, 1).setUsage(THREE.DynamicDrawUsage);
    this.headSizeAttr = new THREE.BufferAttribute(this.headSize, 1).setUsage(THREE.DynamicDrawUsage);
    this.headGeoAttrs(headGeo);

    this.pointMaterial = new THREE.ShaderMaterial({
      vertexShader: POINTS_VERTEX,
      fragmentShader: POINTS_FRAGMENT,
      uniforms: { uScale: { value: 1000 } },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      fog: false,
    });
    this.points = new THREE.Points(headGeo, this.pointMaterial);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    this.points.visible = false;

    // ----- trail segments -----
    const tailGeo = new THREE.BufferGeometry();
    this.tailPosAttr = new THREE.BufferAttribute(this.tailPos, 3).setUsage(THREE.DynamicDrawUsage);
    this.tailColorAttr = new THREE.BufferAttribute(this.tailColor, 3).setUsage(THREE.DynamicDrawUsage);
    tailGeo.setAttribute("position", this.tailPosAttr);
    tailGeo.setAttribute("color", this.tailColorAttr);
    const tailMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      fog: false,
      toneMapped: false,
    });
    this.lines = new THREE.LineSegments(tailGeo, tailMat);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 5;
    this.lines.visible = false;

    scene.add(this.points, this.lines);
  }

  private headGeoAttrs(geo: THREE.BufferGeometry) {
    geo.setAttribute("position", this.headPosAttr);
    geo.setAttribute("aColor", this.headColorAttr);
    geo.setAttribute("aAlpha", this.headAlphaAttr);
    geo.setAttribute("aSize", this.headSizeAttr);
  }

  setScale(scale: number) {
    this.pointMaterial.uniforms.uScale.value = scale;
  }

  private spawnRaw(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size: number,
    gravity: number,
    drag: number,
    trail: number,
    r: number,
    g: number,
    b: number,
    alpha = 1,
  ) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % MAX;
    const i3 = i * 3;
    this.pos[i3] = x;
    this.pos[i3 + 1] = y;
    this.pos[i3 + 2] = z;
    this.vel[i3] = vx;
    this.vel[i3 + 1] = vy;
    this.vel[i3 + 2] = vz;
    this.age[i] = 0;
    this.maxLife[i] = life;
    this.gravity[i] = gravity;
    this.drag[i] = drag;
    this.trailLen[i] = trail;
    this.alive[i] = 1;
    this.baseColor[i3] = r;
    this.baseColor[i3 + 1] = g;
    this.baseColor[i3 + 2] = b;
    this.headColor[i3] = r;
    this.headColor[i3 + 1] = g;
    this.headColor[i3 + 2] = b;
    this.headSize[i] = size;
    this.headAlpha[i] = alpha;
    this.headPos[i3] = x;
    this.headPos[i3 + 1] = y;
    this.headPos[i3 + 2] = z;
  }

  private prepareRender() {
    this.points.visible = true;
    this.lines.visible = true;
    this.wasActive = true;
    this.headColorAttr.needsUpdate = true;
    this.headSizeAttr.needsUpdate = true;
  }

  burst(options: BurstOptions) {
    const {
      origin,
      palette = [PALETTE.goldBright, PALETTE.gold, PALETTE.cream],
      count = 190,
      power = 7.2,
      life = [1.7, 2.8],
      size = [0.075, 0.16],
      gravity = 2.6,
      drag = 0.72,
      trail = undefined,
      direction = "sphere",
      normal,
      spread = 0.3,
      upBias = 0,
      droop = 0,
      flash = false,
    } = options;

    const rng = this.rng;
    const colors = palette.map((hex) => new THREE.Color(hex));

    this.prepareRender();

    if (flash) {
      // A small, soft bloom at the centre of the break. Kept modest in world
      // units so it never swamps the burst or the copy beside it.
      for (let f = 0; f < 2; f++) {
        const s = power * (f === 0 ? 0.13 : 0.22);
        this.spawnRaw(origin.x, origin.y, origin.z, 0, 0, 0, 0.08 + f * 0.05, s, 0, 0, 0, 1.1, 0.96, 0.78, 0.4);
      }
    }

    if (direction === "ring") {
      const n = normal ? normal.clone().normalize() : new THREE.Vector3(rng.sign(), rng.range(-0.5, 0.5), rng.sign()).normalize();
      const ref = Math.abs(n.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      const u = new THREE.Vector3().crossVectors(n, ref).normalize();
      const v = new THREE.Vector3().crossVectors(n, u).normalize();
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + rng.range(-0.05, 0.05);
        const speed = power * rng.range(0.92, 1.06);
        const dx = u.x * Math.cos(angle) + v.x * Math.sin(angle) + n.x * rng.range(-0.05, 0.05);
        const dy = u.y * Math.cos(angle) + v.y * Math.sin(angle) + n.y * rng.range(-0.05, 0.05) - droop;
        const dz = u.z * Math.cos(angle) + v.z * Math.sin(angle) + n.z * rng.range(-0.05, 0.05);
        this.emitParticle(origin, dx, dy, dz, speed, colors, life, size, gravity, drag, trail, rng);
      }
    } else if (direction === "cone") {
      for (let i = 0; i < count; i++) {
        const angle = rng.next() * Math.PI * 2;
        const radius = Math.tan(spread) * Math.sqrt(rng.next());
        const dx = Math.cos(angle) * radius;
        const dz = Math.sin(angle) * radius;
        const len = Math.hypot(dx, 1, dz);
        const speed = power * rng.range(0.55, 1.05);
        this.emitParticle(origin, dx / len, 1 / len, dz / len, speed, colors, life, size, gravity, drag, trail, rng);
      }
    } else {
      for (let i = 0; i < count; i++) {
        const u = rng.range(-1, 1);
        const theta = rng.next() * Math.PI * 2;
        const ring = Math.sqrt(1 - u * u);
        let dx = ring * Math.cos(theta);
        let dy = u + upBias;
        let dz = ring * Math.sin(theta);
        const len = Math.hypot(dx, dy, dz) || 1;
        dx /= len;
        dy /= len;
        dz /= len;
        const speed = power * rng.range(0.58, 1.0);
        this.emitParticle(origin, dx, dy - droop, dz, speed, colors, life, size, gravity, drag, trail, rng);
      }
    }
  }

  private emitParticle(
    origin: THREE.Vector3,
    dx: number,
    dy: number,
    dz: number,
    speed: number,
    colors: THREE.Color[],
    life: [number, number],
    size: [number, number],
    gravity: number,
    drag: number,
    trail: number | undefined,
    rng: ReturnType<typeof createRng>,
  ) {
    const base = colors[Math.floor(rng.next() * colors.length) % colors.length];
    const c = this.scratchColor.copy(base).lerp(this.white, rng.range(0, 0.24));
    const brightness = rng.range(0.82, 1.15);
    const r = c.r * brightness;
    const g = c.g * brightness;
    const b = c.b * brightness;
    this.spawnRaw(
      origin.x + dx * rng.range(0, 0.2),
      origin.y + dy * rng.range(0, 0.2),
      origin.z + dz * rng.range(0, 0.2),
      dx * speed,
      dy * speed,
      dz * speed,
      rng.range(life[0], life[1]),
      rng.range(size[0], size[1]),
      gravity * rng.range(0.84, 1.18),
      drag * rng.range(0.85, 1.15),
      trail ?? rng.range(0.06, 0.105),
      r,
      g,
      b,
    );
  }

  /** Classic spherical break. */
  peony(origin: THREE.Vector3, palette: number[], overrides: Partial<BurstOptions> = {}) {
    this.burst({
      origin,
      palette,
      count: 210,
      power: 7.6,
      life: [1.9, 3.0],
      size: [0.13, 0.27],
      gravity: 2.5,
      drag: 0.72,
      flash: true,
      ...overrides,
    });
  }

  /** A clean expanding ring, random plane unless a normal is supplied. */
  ring(origin: THREE.Vector3, palette: number[], overrides: Partial<BurstOptions> = {}) {
    this.burst({
      origin,
      palette,
      direction: "ring",
      count: 195,
      power: 6.7,
      life: [1.8, 2.8],
      size: [0.115, 0.235],
      gravity: 1.7,
      drag: 0.78,
      flash: true,
      ...overrides,
    });
  }

  /** Slow golden strands that droop like a weeping willow. */
  willow(origin: THREE.Vector3, palette: number[], overrides: Partial<BurstOptions> = {}) {
    this.burst({
      origin,
      palette,
      count: 190,
      power: 5.4,
      life: [2.9, 4.3],
      size: [0.105, 0.205],
      gravity: 3.1,
      drag: 1.02,
      droop: 0.16,
      flash: true,
      ...overrides,
    });
  }

  /** Fine sparkler spray for the stage braziers. */
  fountain(origin: THREE.Vector3, overrides: Partial<BurstOptions> = {}) {
    this.burst({
      origin,
      palette: [PALETTE.goldBright, PALETTE.gold, PALETTE.cream, PALETTE.coral],
      direction: "cone",
      count: 36,
      power: 3.6,
      life: [0.95, 1.75],
      size: [0.065, 0.125],
      gravity: 4.2,
      drag: 0.45,
      trail: 0.03,
      spread: 0.24,
      flash: false,
      ...overrides,
    });
  }

  update(dt: number, time: number) {
    let alive = 0;

    for (let i = 0; i < MAX; i++) {
      if (!this.alive[i]) continue;

      let age = this.age[i] + dt;
      const life = this.maxLife[i];

      if (age >= life) {
        this.alive[i] = 0;
        this.headAlpha[i] = 0;
        this.headSize[i] = 0;
        const i6 = i * 6;
        this.tailColor[i6] = 0;
        this.tailColor[i6 + 1] = 0;
        this.tailColor[i6 + 2] = 0;
        this.tailColor[i6 + 3] = 0;
        this.tailColor[i6 + 4] = 0;
        this.tailColor[i6 + 5] = 0;
        continue;
      }

      const i3 = i * 3;
      const i6 = i * 6;
      const dragK = Math.exp(-this.drag[i] * dt);
      let vx = this.vel[i3] * dragK;
      let vy = this.vel[i3 + 1] * dragK - this.gravity[i] * dt;
      let vz = this.vel[i3 + 2] * dragK;
      this.vel[i3] = vx;
      this.vel[i3 + 1] = vy;
      this.vel[i3 + 2] = vz;

      const px = this.pos[i3] + vx * dt;
      const py = this.pos[i3 + 1] + vy * dt;
      const pz = this.pos[i3 + 2] + vz * dt;
      this.pos[i3] = px;
      this.pos[i3 + 1] = py;
      this.pos[i3 + 2] = pz;
      this.age[i] = age;

      const f = clamp01(age / life);
      const fade = smoothstep(0, 0.035, f) * (1 - smoothstep(0.52, 1, f));
      const flicker = 0.76 + 0.24 * Math.sin(time * 31 + i * 2.17);
      const alpha = fade * flicker;

      this.headPos[i3] = px;
      this.headPos[i3 + 1] = py;
      this.headPos[i3 + 2] = pz;
      this.headAlpha[i] = alpha;

      const r = this.baseColor[i3];
      const g = this.baseColor[i3 + 1];
      const b = this.baseColor[i3 + 2];
      const t = this.trailLen[i];

      // Head vertex.
      this.tailPos[i6] = px;
      this.tailPos[i6 + 1] = py;
      this.tailPos[i6 + 2] = pz;
      this.tailColor[i6] = r * alpha * 0.9;
      this.tailColor[i6 + 1] = g * alpha * 0.9;
      this.tailColor[i6 + 2] = b * alpha * 0.9;

      // Tail vertex: one short step back along the velocity vector.
      this.tailPos[i6 + 3] = px - vx * t;
      this.tailPos[i6 + 4] = py - vy * t;
      this.tailPos[i6 + 5] = pz - vz * t;
      this.tailColor[i6 + 3] = r * alpha * 0.24;
      this.tailColor[i6 + 4] = g * alpha * 0.24;
      this.tailColor[i6 + 5] = b * alpha * 0.24;

      alive++;
    }

    this.headPosAttr.needsUpdate = true;
    this.headAlphaAttr.needsUpdate = true;
    this.tailPosAttr.needsUpdate = true;
    this.tailColorAttr.needsUpdate = true;

    if (alive === 0 && this.wasActive) {
      this.points.visible = false;
      this.lines.visible = false;
      this.wasActive = false;
    }
  }
}
