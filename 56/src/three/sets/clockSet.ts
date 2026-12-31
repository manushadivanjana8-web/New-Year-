import * as THREE from "three";
import type { SetContext, WorldSet } from "../types";
import {
  PALETTE,
  TAU,
  clamp01,
  createCanvas2D,
  createDarkMetal,
  createGlowSprite,
  createGlowTexture,
  createGoldMaterial,
  createHaloTexture,
  createMoonTexture,
  createRadialFadeTexture,
  createRng,
} from "../utils";

const CLOCK_Y = 5.2;
const TIME_BASE = 23 * 3600 + 53 * 60 + 30;
const TO_MIDNIGHT = 390;

function createClockFaceTexture() {
  const S = 1024;
  const H = S / 2;
  const R = 500;
  const { canvas, ctx } = createCanvas2D(S, S);

  ctx.fillStyle = "#04070f";
  ctx.fillRect(0, 0, S, S);
  ctx.save();
  ctx.beginPath();
  ctx.arc(H, H, R, 0, TAU);
  ctx.clip();

  const base = ctx.createRadialGradient(H - R * 0.18, H - R * 0.22, R * 0.04, H, H, R * 1.04);
  base.addColorStop(0, "#243558");
  base.addColorStop(0.42, "#111c36");
  base.addColorStop(0.82, "#0a1122");
  base.addColorStop(1, "#060b16");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);

  // Quiet guilloché rings under everything else.
  const rings: Array<[number, number, number]> = [
    [0.33, 0.1, 1.4],
    [0.41, 0.085, 1.2],
    [0.52, 0.07, 1.4],
    [0.6, 0.055, 1.2],
  ];
  for (const [fraction, alpha, width] of rings) {
    ctx.beginPath();
    ctx.arc(H, H, R * fraction, 0, TAU);
    ctx.strokeStyle = `rgba(229,190,120,${alpha})`;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  // Minute and hour track.
  for (let i = 0; i < 60; i++) {
    const angle = (i / 60) * TAU;
    const major = i % 5 === 0;
    const r1 = R * (major ? 0.805 : 0.878);
    const r2 = R * 0.946;
    ctx.beginPath();
    ctx.moveTo(H + Math.sin(angle) * r1, H - Math.cos(angle) * r1);
    ctx.lineTo(H + Math.sin(angle) * r2, H - Math.cos(angle) * r2);
    ctx.strokeStyle = major ? "rgba(245,233,214,0.94)" : "rgba(229,190,120,0.56)";
    ctx.lineWidth = major ? 5.5 : 2.2;
    ctx.lineCap = "round";
    ctx.stroke();
  }

  // Small diamond hour markers.
  for (let h = 1; h < 12; h++) {
    if (h % 3 === 0) continue;
    const angle = (h / 12) * TAU;
    const x = H + Math.sin(angle) * R * 0.695;
    const y = H - Math.cos(angle) * R * 0.695;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 0);
    ctx.lineTo(0, 8);
    ctx.lineTo(-6, 0);
    ctx.closePath();
    ctx.fillStyle = "rgba(232,195,130,0.78)";
    ctx.fill();
    ctx.restore();
  }

  // Hand-drawn Georgia numerals have an elegant old-world rhythm at this size.
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `600 ${Math.round(R * 0.2)}px Georgia, "Times New Roman", serif`;
  ctx.fillStyle = "#f3e7d4";
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  const nR = R * 0.665;
  const numerals: Array<[string, number, number]> = [
    ["XII", H, H - nR - 2],
    ["III", H + nR, H + 8],
    ["VI", H, H + nR + 4],
    ["IX", H - nR, H + 8],
  ];
  for (const [label, x, y] of numerals) ctx.fillText(label, x, y);
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  const spaced = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  spaced.letterSpacing = "0.24em";
  ctx.font = `600 ${Math.round(R * 0.035)}px Manrope, "Helvetica Neue", Arial, sans-serif`;
  ctx.fillStyle = "rgba(232,197,136,0.9)";
  ctx.fillText("NOCTURNE", H, H - R * 0.465);
  spaced.letterSpacing = "0.3em";
  ctx.font = `500 ${Math.round(R * 0.026)}px Manrope, "Helvetica Neue", Arial, sans-serif`;
  ctx.fillStyle = "rgba(232,197,136,0.58)";
  ctx.fillText("MIDNIGHT", H, H + R * 0.43);
  spaced.letterSpacing = "0em";

  // A soft sweep of glass light in the upper-left quadrant.
  ctx.save();
  ctx.translate(H - R * 0.3, H - R * 0.34);
  ctx.scale(1, 0.62);
  const glass = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.62);
  glass.addColorStop(0, "rgba(255,255,255,0.16)");
  glass.addColorStop(0.5, "rgba(255,255,255,0.05)");
  glass.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.arc(0, 0, R * 0.62, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Inner rim shadow.
  ctx.beginPath();
  ctx.arc(H, H, R * 0.985, 0, TAU);
  ctx.strokeStyle = "rgba(0,0,0,0.55)";
  ctx.lineWidth = R * 0.03;
  ctx.stroke();
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function createHandGeometry(length: number, width: number, tail: number) {
  const shape = new THREE.Shape();
  const w = width / 2;
  shape.moveTo(-w, -tail);
  shape.lineTo(w, -tail);
  shape.lineTo(w * 0.8, length * 0.74);
  shape.lineTo(0, length);
  shape.lineTo(-w * 0.8, length * 0.74);
  shape.closePath();

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.009,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geometry.translate(0, 0, -0.014);
  return geometry;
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

function additiveLine(color: number, opacity: number) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
}

export function createClockSet(): WorldSet {
  const group = new THREE.Group();
  const rng = createRng(101);
  const glowTexture = createGlowTexture();
  const haloTexture = createHaloTexture();
  const fadeTexture = createRadialFadeTexture();
  const moonTexture = createMoonTexture();

  const gold = createGoldMaterial({ roughness: 0.2, emissiveIntensity: 0.32 });
  const caseMetal = createDarkMetal({ clearcoat: 1, clearcoatRoughness: 0.22, roughness: 0.24 });

  // ----- floor -----
  const floorMaterial = new THREE.MeshStandardMaterial({
    color: 0x081021,
    metalness: 0.82,
    roughness: 0.26,
    envMapIntensity: 1.35,
    transparent: true,
    alphaMap: fadeTexture,
    depthWrite: false,
  });
  const floor = mesh(group, new THREE.CircleGeometry(11.6, 96), floorMaterial, 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  floor.renderOrder = -3;

  const flatRing = (radius: number, tube: number, opacity: number) => {
    const ring = mesh(group, new THREE.TorusGeometry(radius, tube, 6, 160), additiveLine(PALETTE.gold, opacity), 0, 0.014, 0);
    ring.rotation.x = Math.PI / 2;
    return ring;
  };
  flatRing(6.4, 0.018, 0.34);
  flatRing(9.7, 0.03, 0.2);

  // ----- plinth and pedestal -----
  mesh(group, new THREE.CylinderGeometry(3.1, 3.22, 0.55, 72), caseMetal, 0, 0.275, 0);
  mesh(group, new THREE.TorusGeometry(3.12, 0.034, 8, 140), gold, 0, 0.562, 0).rotation.x = Math.PI / 2;
  mesh(group, new THREE.CylinderGeometry(0.56, 0.98, 1.8, 44), caseMetal, 0, 1.45, 0);
  mesh(group, new THREE.CylinderGeometry(0.64, 0.68, 0.12, 44), gold, 0, 2.31, 0);
  mesh(group, new THREE.TorusGeometry(1.0, 0.034, 8, 80), gold, 0, 0.65, 0).rotation.x = Math.PI / 2;

  // Contact shadow: a soft dark wipe across the plinth top.
  const shadowMaterial = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.55,
    alphaMap: fadeTexture,
    depthWrite: false,
  });
  const shadow = mesh(group, new THREE.PlaneGeometry(4.6, 4.6), shadowMaterial, 0, 0.557, 0);
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = -2;

  // A warm seam of light around the foot of the pedestal.
  const underGlow = createGlowSprite(glowTexture, 0xffa65e, 0.24, 5.4, 1.4);
  underGlow.position.set(0, 0.7, 0.2);
  group.add(underGlow);

  // ----- the clock -----
  const clock = new THREE.Group();
  clock.position.set(0, CLOCK_Y, 0);
  clock.rotation.y = -0.05;
  group.add(clock);

  mesh(clock, new THREE.CylinderGeometry(2.9, 2.9, 0.8, 80), caseMetal, 0, 0, -0.03).rotation.x = Math.PI / 2;
  mesh(clock, new THREE.TorusGeometry(2.88, 0.055, 10, 140), gold, 0, 0, -0.4);
  mesh(clock, new THREE.TorusGeometry(2.56, 0.145, 24, 140), gold, 0, 0, 0.41);

  const faceTexture = createClockFaceTexture();
  const faceMaterial = new THREE.MeshStandardMaterial({
    map: faceTexture,
    emissive: new THREE.Color(0xffe1b0),
    emissiveMap: faceTexture,
    emissiveIntensity: 0.26,
    roughness: 0.46,
    metalness: 0.28,
    envMapIntensity: 0.8,
  });
  mesh(clock, new THREE.CircleGeometry(2.44, 96), faceMaterial, 0, 0, 0.432);
  mesh(clock, new THREE.TorusGeometry(2.28, 0.02, 8, 140), gold, 0, 0, 0.452);

  // Raised hour batons around the bezel.
  for (let i = 0; i < 12; i++) {
    const major = i % 3 === 0;
    const angle = (i / 12) * TAU;
    const radius = 2.34;
    const baton = mesh(
      clock,
      new THREE.BoxGeometry(major ? 0.07 : 0.038, major ? 0.28 : 0.15, 0.034),
      gold,
      Math.sin(angle) * radius,
      Math.cos(angle) * radius,
      0.452,
    );
    baton.rotation.z = -angle;
  }

  const hourHand = mesh(clock, createHandGeometry(1.46, 0.17, 0.2), gold, 0, 0, 0.47);
  const minuteHand = mesh(clock, createHandGeometry(2.03, 0.118, 0.22), gold, 0, 0, 0.5);
  const secondHand = mesh(
    clock,
    createHandGeometry(2.14, 0.03, 0.44),
    new THREE.MeshStandardMaterial({
      color: PALETTE.coral,
      metalness: 0.75,
      roughness: 0.25,
      emissive: new THREE.Color(0x4a1c12),
      emissiveIntensity: 0.5,
    }),
    0,
    0,
    0.53,
  );
  mesh(clock, new THREE.CylinderGeometry(0.17, 0.17, 0.1, 32), gold, 0, 0, 0.59).rotation.x = Math.PI / 2;
  mesh(
    clock,
    new THREE.SphereGeometry(0.075, 20, 16),
    new THREE.MeshBasicMaterial({ color: 0xffb18c, toneMapped: false }),
    0,
    0,
    0.65,
  );

  // Halos sit behind the case so the clock reads as lit from within the night.
  const haloLarge = createGlowSprite(glowTexture, 0xff9d62, 0.2, 17, 15);
  haloLarge.position.set(0, CLOCK_Y, -1.5);
  group.add(haloLarge);
  const halo = createGlowSprite(haloTexture, 0xffbf85, 0.55, 12.4, 10.2);
  halo.position.set(0, CLOCK_Y, -0.9);
  group.add(halo);

  // ----- orbiting rings -----
  const orbiter = new THREE.Group();
  orbiter.position.y = CLOCK_Y;
  group.add(orbiter);

  const ringMaterialA = additiveLine(0xf5d8a6, 0.5);
  const ringMaterialB = additiveLine(0xe7bd84, 0.36);
  const pivotA = new THREE.Group();
  const pivotB = new THREE.Group();
  orbiter.add(pivotA, pivotB);

  const ringA = mesh(pivotA, new THREE.TorusGeometry(4.25, 0.016, 6, 180), ringMaterialA);
  ringA.rotation.set(1.08, 0.3, 0);
  const ringB = mesh(pivotB, new THREE.TorusGeometry(5.2, 0.013, 6, 180), ringMaterialB);
  ringB.rotation.set(1.3, 0, -0.4);

  const beadA = createGlowSprite(glowTexture, 0xffe4b8, 0.9, 0.55);
  beadA.position.set(4.25 * Math.cos(0.9), 4.25 * Math.sin(0.9), 0);
  ringA.add(beadA);
  const beadB = createGlowSprite(glowTexture, 0xffcf99, 0.75, 0.4);
  beadB.position.set(5.2 * Math.cos(2.5), 5.2 * Math.sin(2.5), 0);
  ringB.add(beadB);

  // ----- moon, far behind the clock -----
  const moonMaterial = new THREE.SpriteMaterial({
    map: moonTexture,
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
    fog: false,
  });
  const moon = new THREE.Sprite(moonMaterial);
  moon.scale.set(8.6, 8.6, 1);
  moon.position.set(5.6, 13.2, -22);
  group.add(moon);

  // ----- out-of-focus bokeh -----
  const bokeh: Array<{ sprite: THREE.Sprite; bx: number; by: number; phase: number }> = [];
  for (let i = 0; i < 11; i++) {
    const sprite = createGlowSprite(glowTexture, 0xffc387, rng.range(0.035, 0.095), rng.range(1.4, 3.6));
    const bx = rng.range(-9, 10);
    const by = rng.range(1.6, 10.5);
    sprite.position.set(bx, by, rng.range(-6, -16));
    group.add(sprite);
    bokeh.push({ sprite, bx, by, phase: rng.next() * TAU });
  }

  let ringScale = 1;

  return {
    group,
    update({ time, dt, progress, compact }: SetContext) {
      const pTime = clamp01(progress / 0.32);
      const absSeconds = TIME_BASE + pTime * TO_MIDNIGHT + time * 0.55;
      const secondsOfDay = ((absSeconds % 86400) + 86400) % 86400;
      const hours = Math.floor(secondsOfDay / 3600);
      const minutes = Math.floor((secondsOfDay % 3600) / 60);
      const seconds = secondsOfDay % 60;

      const hourAngle = ((hours % 12) + minutes / 60 + seconds / 3600) * 30;
      const minuteAngle = (minutes + seconds / 60) * 6;
      const secondAngle = seconds * 6;

      hourHand.rotation.z = -hourAngle * THREE.MathUtils.DEG2RAD;
      minuteHand.rotation.z = -minuteAngle * THREE.MathUtils.DEG2RAD;
      secondHand.rotation.z = -secondAngle * THREE.MathUtils.DEG2RAD;

      ringScale = THREE.MathUtils.damp(ringScale, compact ? 0.72 : 1, 6, dt);
      orbiter.scale.setScalar(ringScale);
      pivotA.rotation.y = time * 0.05 + 0.35;
      pivotB.rotation.y = -time * 0.038 + 2.2;
      pivotB.rotation.x = Math.sin(time * 0.14) * 0.07;

      halo.material.opacity = 0.52 + Math.sin(time * 0.7) * 0.035;
      haloLarge.material.opacity = 0.19 + Math.sin(time * 0.5 + 1.1) * 0.02;
      ringMaterialA.opacity = 0.47 + Math.sin(time * 0.85) * 0.06;
      ringMaterialB.opacity = 0.33 + Math.sin(time * 0.7 + 2.1) * 0.05;
      beadA.scale.setScalar(0.55 + Math.sin(time * 1.3) * 0.07);
      moon.position.y = 13.2 + Math.sin(time * 0.11) * 0.12;

      for (const item of bokeh) {
        item.sprite.position.x = item.bx + Math.sin(time * 0.12 + item.phase) * 0.36;
        item.sprite.position.y = item.by + Math.cos(time * 0.1 + item.phase) * 0.24;
      }
    },
  };
}
