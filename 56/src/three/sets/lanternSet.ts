import * as THREE from "three";
import { createLantern } from "../lantern";
import type { SetContext, WorldSet } from "../types";
import {
  PALETTE,
  TAU,
  createGlowSprite,
  createGlowTexture,
  createMoonTexture,
  createRadialFadeTexture,
  createRng,
  smoothstep,
} from "../utils";

const RISE_HEIGHT = 21;
const RISE_START = 0.9;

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

interface FloatingLantern {
  rig: ReturnType<typeof createLantern>;
  initY: number;
  speed: number;
  baseX: number;
  baseZ: number;
  size: number;
  seed: number;
}

export function createLanternSet(): WorldSet {
  const group = new THREE.Group();
  const rng = createRng(202);
  const glowTexture = createGlowTexture();
  const fadeTexture = createRadialFadeTexture();
  const moonTexture = createMoonTexture();

  // Everything visual hangs off this wrapper so the whole vignette can slide a
  // little to the left of the copy column on wide screens.
  const content = new THREE.Group();
  group.add(content);

  // ----- moonlit water -----
  const waterMaterial = new THREE.MeshStandardMaterial({
    color: 0x071223,
    metalness: 0.86,
    roughness: 0.36,
    envMapIntensity: 0.95,
    transparent: true,
    alphaMap: fadeTexture,
    depthWrite: false,
  });
  const water = new THREE.Mesh(new THREE.CircleGeometry(12.8, 96), waterMaterial);
  water.rotation.x = -Math.PI / 2;
  water.renderOrder = -3;
  content.add(water);

  // Expanding rings on the water's surface.
  const ripples: Array<{ mesh: THREE.Mesh; material: THREE.MeshBasicMaterial; offset: number; maxScale: number }> = [];
  for (let i = 0; i < 5; i++) {
    const material = additiveLine(PALETTE.gold, 0);
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(1, 0.0075, 5, 128), material);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.y = 0.025;
    mesh.renderOrder = -1;
    content.add(mesh);
    ripples.push({ mesh, material, offset: i / 5, maxScale: 11.8 });
  }

  // ----- lanterns -----
  const lanterns: FloatingLantern[] = [];
  const lanternGroup = new THREE.Group();
  content.add(lanternGroup);

  const curated: Array<[number, number, number, number]> = [
    // x, z, initial height, size
    [4.4, 2.4, 3.4, 0.86],
    [-3.4, 1.6, 6.6, 0.82],
    [0.4, -2.2, 9.4, 0.94],
    [5.6, -3.4, 7.6, 0.68],
    [-5.2, -3.6, 11.2, 0.78],
    [2.2, -5.6, 5.0, 0.72],
    [-1.8, 3.0, 12.4, 0.66],
    [3.6, -7.0, 13.6, 0.7],
  ];

  const makeFloater = (x: number, z: number, initY: number, size: number, speed: number) => {
    const rig = createLantern(glowTexture);
    const seed = rng.next() * TAU;
    rig.seed = seed;
    rig.group.position.set(x, initY, z);
    rig.group.scale.setScalar(size);
    lanternGroup.add(rig.group);
    lanterns.push({ rig, initY, speed, baseX: x, baseZ: z, size, seed });
  };

  for (const [x, z, initY, size] of curated) {
    makeFloater(x, z, initY, size, rng.range(0.15, 0.23));
  }

  for (let i = 0; i < 24; i++) {
    const angle = rng.next() * TAU;
    const radius = 1.7 + Math.sqrt(rng.next()) * 4.5;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius * 0.86 - 1.1;
    const initY = rng.range(RISE_START, RISE_START + RISE_HEIGHT);
    const size = rng.range(0.42, 0.8);
    makeFloater(x, z, initY, size, rng.range(0.18, 0.34));
  }

  // Warm pool of light at the heart of the cloud.
  const lanternLight = new THREE.PointLight(0xffb15e, 46, 26, 2);
  lanternLight.position.set(0, 6.2, 3.2);
  content.add(lanternLight);

  // Soft reflections / pools on the water beneath a few lanterns.
  const reflectionMaterial = new THREE.SpriteMaterial({
    map: glowTexture,
    color: 0xffa85c,
    transparent: true,
    opacity: 0.1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const reflections: Array<{ sprite: THREE.Sprite; base: number; phase: number }> = [];
  for (let i = 0; i < 8; i++) {
    const angle = rng.next() * TAU;
    const radius = rng.range(2.4, 7.4);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius * 0.8 - 0.6;
    const sprite = new THREE.Sprite(reflectionMaterial);
    sprite.position.set(x, 0.5, z);
    sprite.scale.set(1.15, rng.range(2.2, 3.8), 1);
    content.add(sprite);
    reflections.push({ sprite, base: 0.075 + rng.range(0, 0.05), phase: rng.next() * TAU });
  }

  // ----- moon -----
  const moonMaterial = new THREE.SpriteMaterial({
    map: moonTexture,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    fog: false,
  });
  const moon = new THREE.Sprite(moonMaterial);
  moon.scale.set(8.4, 8.4, 1);
  moon.position.set(-4.6, 13.0, -21);
  content.add(moon);

  // A pinch of out-of-focus warmth in the middle distance.
  for (let i = 0; i < 7; i++) {
    const sprite = createGlowSprite(glowTexture, 0xffbd7a, rng.range(0.03, 0.075), rng.range(1.6, 3.8));
    sprite.position.set(rng.range(-7, 7), rng.range(1.6, 9), rng.range(-10, -4));
    content.add(sprite);
  }

  return {
    group,
    update({ time, progress, compact }: SetContext) {
      // A slightly tighter cloud on narrow screens keeps plenty of lanterns in frame.
      lanternGroup.scale.set(compact ? 0.88 : 1, 1, compact ? 0.88 : 1);
      // On desktop the copy sits on the right, so the vignette slides left.
      content.position.x = compact ? 0 : -5.0;

      for (const item of lanterns) {
        const local = (((item.initY - RISE_START + item.speed * time) % RISE_HEIGHT) + RISE_HEIGHT) % RISE_HEIGHT;
        const y = RISE_START + local;
        const enter = smoothstep(0, 1.6, local);
        const exit = 1 - smoothstep(RISE_HEIGHT - 3.0, RISE_HEIGHT, local);
        const visibility = enter * exit;
        const targetScale = item.size * visibility;

        const x = item.baseX + Math.sin(time * 0.23 + item.seed) * 0.36;
        const z = item.baseZ + Math.cos(time * 0.19 + item.seed * 1.7) * 0.28;

        item.rig.group.position.set(x, y, z);
        item.rig.group.scale.setScalar(Math.max(0.0001, targetScale));
        item.rig.group.visible = visibility > 0.001;
        item.rig.group.rotation.set(
          Math.cos(time * 0.24 + item.seed) * 0.035,
          time * 0.045 + item.seed,
          Math.sin(time * 0.3 + item.seed) * 0.04,
        );

        const flicker = Math.sin(time * 4.2 + item.seed * 3.1) * 0.08 + Math.sin(time * 9.7 + item.seed) * 0.035;
        item.rig.paper.emissiveIntensity = 1.12 + flicker;
        item.rig.glow.material.opacity = 0.27 + flicker * 0.3;
      }

      lanternLight.intensity = 46 * (1 + Math.sin(time * 2.1) * 0.055 + Math.sin(time * 5.3) * 0.02);
      lanternLight.position.y = 6.2 + Math.sin(time * 0.32) * 0.25;

      for (const ripple of ripples) {
        const phase = (time * 0.072 + ripple.offset) % 1;
        const scale = 1.15 + phase * ripple.maxScale;
        ripple.mesh.scale.setScalar(scale);
        ripple.material.opacity = Math.pow(1 - phase, 2) * 0.32 * smoothstep(0, 0.07, phase);
      }

      for (const reflection of reflections) {
        reflection.sprite.material.opacity = reflection.base + Math.sin(time * 1.1 + reflection.phase) * 0.025;
      }

      moon.position.y = 13.0 + Math.sin(time * 0.1 + 0.8) * 0.12;
      // The lanterns carry the story from here on, so scroll only adds a little lift.
      lanternGroup.position.y = (progress - 0.25) * 1.2;
    },
  };
}
