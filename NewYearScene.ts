import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { NEXT_YEAR } from "../constants";
import { type Ambient, createAmbient } from "./ambient";
import { FireworkSystem } from "./fireworks";
import { createClockSet } from "./sets/clockSet";
import { createFinaleSet } from "./sets/finaleSet";
import { createLanternSet } from "./sets/lanternSet";
import { createMidnightSet, MIDNIGHT_FOUNTAINS } from "./sets/midnightSet";
import type { SceneApi, SetContext, WorldSet } from "./types";
import {
  FIREWORK_PALETTES,
  SET_Z,
  clamp01,
  createEnvironment,
  createRng,
  damp,
  dampAngle,
  smoothstep,
  type Rng,
} from "./utils";

interface Waypoint {
  tx: number;
  ty: number;
  tz: number;
  r: number;
  az: number;
  el: number;
}

const WAYPOINTS_DESKTOP: Waypoint[] = [
  // Hero: clock and moon on the right, copy on the left.
  { tx: -4.6, ty: 4.8, tz: SET_Z[0], r: 18.0, az: 0.08, el: 0.035 },
  // Close-up: lean in on the hands as midnight approaches.
  { tx: -2.8, ty: 5.0, tz: SET_Z[0], r: 12.4, az: -0.26, el: 0.0 },
  // Lanterns: the cloud drifts to the left, copy sits on the right.
  { tx: 2.9, ty: 6.4, tz: SET_Z[1], r: 15.8, az: 0.42, el: 0.1 },
  // Midnight: fireworks above, the year glowing at centre-right.
  { tx: -4.0, ty: 5.5, tz: SET_Z[2], r: 22.4, az: -0.08, el: 0.02 },
  // First light: a wide, steady view of the threshold.
  { tx: -4.0, ty: 5.9, tz: SET_Z[3], r: 21.0, az: 0.06, el: 0.04 },
];

const WAYPOINTS_COMPACT: Waypoint[] = [
  { tx: 0, ty: 2.4, tz: SET_Z[0], r: 20.5, az: 0.04, el: 0.015 },
  { tx: 0, ty: 2.8, tz: SET_Z[0], r: 16.0, az: -0.18, el: 0.01 },
  { tx: 0, ty: 6.2, tz: SET_Z[1], r: 20.5, az: 0.18, el: 0.05 },
  { tx: 0, ty: 2.4, tz: SET_Z[2], r: 35.0, az: -0.03, el: 0.01 },
  { tx: 0, ty: 2.2, tz: SET_Z[3], r: 29.0, az: 0.05, el: 0.02 },
];

const SEGMENT_COUNT = WAYPOINTS_DESKTOP.length - 1;
const FOG_COLOR = 0x070b18;

export interface NewYearSceneOptions {
  orbitEnabled?: boolean;
}

export class NewYearScene implements SceneApi {
  readonly renderer: THREE.WebGLRenderer;
  private readonly container: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly sets: WorldSet[];
  private readonly ambient: Ambient;
  private readonly fireworks: FireworkSystem;
  private readonly envTarget: THREE.WebGLRenderTarget;

  private readonly bufferSize = new THREE.Vector2();
  private readonly desired = { tx: 0, ty: 0, tz: 0, r: 0, az: 0, el: 0 };
  private readonly fireRng: Rng = createRng(0xf17e);

  private readonly reducedMotion: boolean;
  private readonly setVisible: boolean[] = [];
  private raf = 0;
  private time = 0;
  private lastFrameMs = 0;
  private lastProgress = -1;
  private progress = 0;
  private actPos = 0;
  private compact = false;
  private uScale = 1000;
  private orbitEnabled: boolean;
  /** While true the camera eases toward the scroll waypoint. It clears only
   * once the camera has actually arrived, so slow devices still settle. */
  private following = true;
  private wishValue = 0;
  private nextFireworkAt = 0;
  private nextFountainAt = 0;
  private midnightIntroDone = false;
  private disposed = false;

  constructor(container: HTMLElement, options: NewYearSceneOptions = {}) {
    this.container = container;
    this.orbitEnabled = options.orbitEnabled ?? true;
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    this.canvas = this.renderer.domElement;
    this.canvas.className = "night-canvas";
    this.canvas.setAttribute("aria-hidden", "true");
    container.appendChild(this.canvas);

    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = null;
    this.scene.fog = new THREE.Fog(FOG_COLOR, 30, 104);

    const env = createEnvironment(this.renderer);
    this.envTarget = env.target;
    this.scene.environment = env.texture;

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 900);
    this.resize();

    // ----- soft, layered light rig -----
    const hemisphere = new THREE.HemisphereLight(0x93abff, 0x1b1424, 0.72);
    this.scene.add(hemisphere);

    const key = new THREE.DirectionalLight(0xffdcb2, 2.1);
    key.position.set(6, 12, 10);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x7f9cff, 1.15);
    rim.position.set(-10, 6, -12);
    this.scene.add(rim);

    const ambientFill = new THREE.AmbientLight(0x25345c, 0.34);
    this.scene.add(ambientFill);

    // ----- the four chapters along the midnight road -----
    this.sets = [createClockSet(), createLanternSet(), createMidnightSet(NEXT_YEAR), createFinaleSet()];
    this.sets.forEach((set, index) => {
      set.group.position.z = SET_Z[index];
      this.scene.add(set.group);
    });

    this.ambient = createAmbient(this.scene);
    this.fireworks = new FireworkSystem(this.scene);
    this.fireworks.setScale(this.uScale);

    // ----- orbit controls: drag to look, scroll to travel -----
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.enablePan = false;
    this.controls.enableZoom = false; // the wheel belongs to the page and the story
    this.controls.rotateSpeed = 0.48;
    this.controls.autoRotateSpeed = 0.11;
    this.controls.minPolarAngle = Math.PI / 2 - 0.58;
    this.controls.maxPolarAngle = Math.PI / 2 + 0.02;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 46;
    this.controls.enabled = this.orbitEnabled;
    this.controls.autoRotate = this.orbitEnabled && !this.reducedMotion;
    this.canvas.style.touchAction = this.orbitEnabled ? "none" : "pan-y";
    this.controls.addEventListener("start", this.handleOrbitStart);

    this.readScroll();
    this.applyWaypointInstant();
    this.lastFrameMs = performance.now();

    window.addEventListener("resize", this.handleResize, { passive: true });
    window.addEventListener("orientationchange", this.handleResize, { passive: true });
    this.raf = requestAnimationFrame(this.animate);
  }

  // ---------------------------------------------------------------- public API

  setOrbitEnabled(enabled: boolean) {
    this.orbitEnabled = enabled;
    this.controls.enabled = enabled;
    this.controls.autoRotate = enabled && !this.reducedMotion;
    this.canvas.style.touchAction = enabled ? "none" : "pan-y";
    if (enabled) this.following = true;
  }

  resetView() {
    this.following = true;
    this.controls.autoRotate = this.orbitEnabled && !this.reducedMotion;
  }

  makeWish() {
    this.wishValue = 1;

    // The visible wish: a bright ring of sparks leaving the orb, followed by softer blooms.
    const finalZ = SET_Z[3];
    const compact = this.compact;
    const finaleSizes: [number, number] = compact ? [0.16, 0.34] : [0.12, 0.26];
    const finaleTrail = compact ? 0.1 : 0.085;

    this.fireworks.ring(new THREE.Vector3(0, 5.75, finalZ + 0.3), [FIREWORK_PALETTES[0][0], FIREWORK_PALETTES[2][2], FIREWORK_PALETTES[0][2]], {
      normal: new THREE.Vector3(0, 0, 1),
      count: compact ? 180 : 240,
      power: compact ? 5.0 : 5.4,
      life: [2.7, 4.3],
      size: finaleSizes,
      gravity: 0.3,
      drag: 1.0,
      trail: finaleTrail,
      flash: true,
    });
    this.fireworks.peony(new THREE.Vector3(0, 6.5, finalZ - 2.9), FIREWORK_PALETTES[1], {
      count: compact ? 150 : 190,
      power: compact ? 3.7 : 4.2,
      life: [2.4, 3.9],
      size: finaleSizes,
      gravity: 0.55,
      drag: 1.12,
      upBias: 0.32,
    });
    this.fireworks.willow(new THREE.Vector3(0, 7.0, finalZ + 1.9), FIREWORK_PALETTES[0], {
      count: compact ? 120 : 150,
      power: compact ? 2.8 : 3.1,
      life: [2.8, 4.2],
      size: finaleSizes,
      gravity: 1.15,
      drag: 1.12,
      droop: 0.04,
    });

    // A larger, later salvo behind the midnight numerals, ready for anyone who scrolls back.
    const midnightZ = SET_Z[2];
    this.fireworks.peony(new THREE.Vector3(-3.4, 9.5, midnightZ - 6.5), FIREWORK_PALETTES[1], {
      count: 230,
      power: 7.3,
      life: [1.9, 3.0],
    });
    this.fireworks.willow(new THREE.Vector3(3.2, 10.4, midnightZ - 10), FIREWORK_PALETTES[0], {
      count: 220,
      power: 5.6,
    });
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.handleResize);
    window.removeEventListener("orientationchange", this.handleResize);

    this.controls.removeEventListener("start", this.handleOrbitStart);
    this.controls.dispose();
    this.scene.environment = null;
    this.envTarget.dispose();

    const seenTextures = new Set<THREE.Texture>();
    const textureKeys = ["map", "alphaMap", "emissiveMap", "envMap", "roughnessMap", "normalMap", "metalnessMap", "aoMap", "lightMap"];

    this.scene.traverse((object) => {
      const withGeometry = object as unknown as { geometry?: THREE.BufferGeometry };
      withGeometry.geometry?.dispose();

      const withMaterial = object as unknown as { material?: THREE.Material | THREE.Material[] };
      if (!withMaterial.material) return;
      const materials = Array.isArray(withMaterial.material) ? withMaterial.material : [withMaterial.material];
      for (const material of materials) {
        const record = material as unknown as Record<string, unknown>;
        for (const key of textureKeys) {
          const candidate = record[key];
          if (candidate instanceof THREE.Texture && !seenTextures.has(candidate)) {
            seenTextures.add(candidate);
            candidate.dispose();
          }
        }
        material.dispose();
      }
    });

    this.scene.clear();
    this.renderer.dispose();
    if (this.canvas.parentElement === this.container) this.container.removeChild(this.canvas);
  }

  // ------------------------------------------------------------------- sizing

  private resize() {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    const compact = width < 900;

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);

    this.compact = compact;
    this.camera.aspect = width / height;
    this.camera.fov = compact ? 46 : 38;
    this.camera.updateProjectionMatrix();

    this.renderer.getDrawingBufferSize(this.bufferSize);
    this.uScale = this.bufferSize.y / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2));
    this.fireworks?.setScale(this.uScale);
  }

  private readonly handleResize = () => {
    this.resize();
    this.following = true;
  };

  /** A drag or touch on the canvas means the visitor is steering now. */
  private readonly handleOrbitStart = () => {
    this.following = false;
  };

  // ----------------------------------------------------------------- scrolling

  private readScroll() {
    const doc = document.documentElement;
    const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
    this.progress = clamp01(window.scrollY / maxScroll);
    this.actPos = this.progress * SEGMENT_COUNT;
  }

  private sampleWaypoint(actPos: number) {
    const list = this.compact ? WAYPOINTS_COMPACT : WAYPOINTS_DESKTOP;
    const i = Math.min(SEGMENT_COUNT - 1, Math.max(0, Math.floor(actPos)));
    const f = smoothstep(0, 1, clamp01(actPos - i));
    const a = list[i];
    const b = list[i + 1];
    const d = this.desired;
    d.tx = a.tx + (b.tx - a.tx) * f;
    d.ty = a.ty + (b.ty - a.ty) * f;
    d.tz = a.tz + (b.tz - a.tz) * f;
    d.r = a.r + (b.r - a.r) * f;
    d.az = a.az + (b.az - a.az) * f;
    d.el = a.el + (b.el - a.el) * f;
    return d;
  }

  private applyWaypointInstant() {
    const wp = this.sampleWaypoint(this.actPos);
    this.controls.target.set(wp.tx, wp.ty, wp.tz);
    const cosEl = Math.cos(wp.el);
    this.camera.position.set(
      wp.tx + wp.r * Math.sin(wp.az) * cosEl,
      wp.ty + wp.r * Math.sin(wp.el),
      wp.tz + wp.r * Math.cos(wp.az) * cosEl,
    );
    this.camera.lookAt(this.controls.target);
    this.controls.update();
  }

  private updateCamera(dt: number, follow: boolean) {
    let arrived = false;

    if (follow) {
      const wp = this.sampleWaypoint(this.actPos);
      const k = 1 - Math.exp(-4.5 * dt);
      const target = this.controls.target;

      // Measure the current orbit before moving the target so that strolling
      // and the gentle auto-rotation survive between chapters.
      const offset = this.camera.position.clone().sub(target);
      const radius = Math.max(0.001, offset.length());
      const azimuth = Math.atan2(offset.x, offset.z);
      const elevation = Math.asin(THREE.MathUtils.clamp(offset.y / radius, -1, 1));

      target.x += (wp.tx - target.x) * k;
      target.y += (wp.ty - target.y) * k;
      target.z += (wp.tz - target.z) * k;

      const nextRadius = damp(radius, wp.r, 4.5, dt);
      const nextAzimuth = dampAngle(azimuth, wp.az, 2.8, dt);
      const nextElevation = damp(elevation, wp.el, 2.8, dt);
      const cosEl = Math.cos(nextElevation);

      this.camera.position.set(
        target.x + nextRadius * Math.sin(nextAzimuth) * cosEl,
        target.y + nextRadius * Math.sin(nextElevation),
        target.z + nextRadius * Math.cos(nextAzimuth) * cosEl,
      );

      const targetError = Math.hypot(wp.tx - target.x, wp.ty - target.y, wp.tz - target.z);
      const angleError = Math.abs(Math.atan2(Math.sin(wp.az - nextAzimuth), Math.cos(wp.az - nextAzimuth)));
      arrived =
        targetError < 0.015 && Math.abs(nextRadius - wp.r) < 0.03 && angleError < 0.004 && Math.abs(nextElevation - wp.el) < 0.004;
    }

    this.controls.update();

    // Hand the camera back to the visitor (and the slow auto-orbit) only once
    // the waypoint has truly been reached.
    if (arrived) this.following = false;
  }

  // ---------------------------------------------------------------- fireworks

  private scheduleFireworks(nowMs: number) {
    const targetZ = this.controls.target.z;
    const nearMidnight = Math.abs(targetZ - SET_Z[2]) < 20;

    if (!nearMidnight) {
      this.nextFireworkAt = Math.max(this.nextFireworkAt, nowMs + 220);
      return;
    }

    const compact = this.compact;
    const baseZ = SET_Z[2];
    const rng = this.fireRng;

    if (!this.midnightIntroDone) {
      this.midnightIntroDone = true;
      const topY = compact ? 10.0 : 8.7;
      this.fireworks.peony(new THREE.Vector3(compact ? -2.6 : -4.6, topY, baseZ - (compact ? 5 : 4.2)), FIREWORK_PALETTES[0], {
        count: compact ? 170 : 230,
        power: compact ? 5.2 : 7.4,
        life: [1.8, 3.0],
      });
      this.fireworks.ring(new THREE.Vector3(compact ? 2.4 : 4.4, topY - 1.3, baseZ - (compact ? 7 : 7.4)), FIREWORK_PALETTES[2], {
        count: compact ? 150 : 195,
        power: compact ? 4.4 : 6.3,
      });
      this.fireworks.willow(new THREE.Vector3(compact ? 0.2 : 0.3, topY + 0.5, baseZ - (compact ? 8 : 10)), FIREWORK_PALETTES[0], {
        count: compact ? 160 : 220,
        power: compact ? 4.2 : 5.5,
      });
      this.nextFireworkAt = nowMs + (this.reducedMotion ? 2200 : 720);
      this.nextFountainAt = nowMs;
    }

    if (nowMs >= this.nextFireworkAt) {
      const palette = rng.pick(FIREWORK_PALETTES);
      const spread = compact ? 5.0 : 8.6;
      const origin = new THREE.Vector3(
        rng.range(-spread, spread),
        compact ? rng.range(7.8, 11.4) : rng.range(7.4, 9.9),
        baseZ - rng.range(3.4, 8.6),
      );
      const roll = rng.next();
      if (roll < 0.5) {
        this.fireworks.peony(origin, palette, {
          count: compact ? 160 : 215,
          power: compact ? rng.range(4.8, 6.2) : rng.range(6.0, 7.8),
        });
      } else if (roll < 0.73) {
        this.fireworks.ring(origin, palette, {
          count: compact ? 150 : 195,
          power: compact ? rng.range(4.2, 5.4) : rng.range(5.2, 6.6),
        });
      } else {
        this.fireworks.willow(origin, palette, {
          count: compact ? 160 : 205,
          power: compact ? rng.range(4.0, 5.0) : rng.range(4.8, 5.8),
        });
      }
      this.nextFireworkAt = nowMs + (this.reducedMotion ? rng.range(1.8, 2.6) * 1000 : rng.range(0.62, 1.2) * 1000);
    }

    // Fine sparklers on the two braziers at the front of the stage.
    if (!this.reducedMotion && nowMs >= this.nextFountainAt) {
      for (const [x, y, z] of MIDNIGHT_FOUNTAINS) {
        this.fireworks.fountain(new THREE.Vector3(x, y, baseZ + z), {
          count: compact ? 20 : 28,
          power: compact ? 2.9 : 3.4,
          size: compact ? [0.09, 0.17] : [0.065, 0.125],
        });
      }
      this.nextFountainAt = nowMs + rng.range(105, 165);
    }
  }

  // ------------------------------------------------------------------- loop

  private readonly animate = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.animate);

    const nowMs = performance.now();
    const rawDt = (nowMs - this.lastFrameMs) / 1000;
    this.lastFrameMs = nowMs;
    // Animation and physics stay on a tight clamp for stability. The camera
    // gets a wider ceiling so that scroll-following still converges quickly
    // on slow devices instead of drifting behind the page.
    const dt = Math.min(Math.max(rawDt, 0.0001), 0.05);
    const cameraDt = Math.min(Math.max(rawDt, 0.0001), 0.26);
    this.time += dt;

    const previous = this.progress;
    this.readScroll();
    if (Math.abs(this.progress - previous) > 1e-5 || this.lastProgress < 0) {
      // New scroll input always re-engages the follow and stays engaged until
      // the camera has settled on the matching waypoint.
      this.following = true;
      this.lastProgress = this.progress;
    }

    this.updateCamera(cameraDt, this.following);

    this.wishValue *= Math.exp(-dt * 1.15);
    if (this.wishValue < 0.001) this.wishValue = 0;

    const context: SetContext = {
      time: this.time,
      dt,
      progress: this.progress,
      act: this.actPos,
      compact: this.compact,
      wish: this.wishValue,
      uScale: this.uScale,
    };

    // Chapters are 44 units apart along the road. Only the chapter the scroll
    // target is parked at (plus a neighbour while travelling between them) is
    // drawn, so scenes never bleed into each other's frame.
    const focusZ = this.controls.target.z;
    for (let i = 0; i < this.sets.length; i++) {
      const distance = Math.abs(focusZ - SET_Z[i]);
      const wasVisible = this.setVisible[i];
      const visible = wasVisible ? distance < 26 : distance < 22;
      if (wasVisible !== visible) this.setVisible[i] = visible;
      if (wasVisible !== visible || visible) this.sets[i].group.visible = visible;
      if (visible) this.sets[i].update(context);
    }

    this.ambient.update(this.time, this.uScale);
    this.fireworks.update(dt, this.time);
    this.scheduleFireworks(nowMs);

    this.renderer.render(this.scene, this.camera);
  };
}
