import * as THREE from "three";
import { FontLoader, type FontData } from "three/addons/loaders/FontLoader.js";
import { TextGeometry } from "three/addons/geometries/TextGeometry.js";
import fontJson from "../../assets/helvetiker_bold.typeface.json";
import type { SetContext, WorldSet } from "../types";
import {
  PALETTE,
  TAU,
  clamp01,
  createDarkMetal,
  createGlowSprite,
  createGlowTexture,
  createGoldMaterial,
  createHaloTexture,
  createRadialFadeTexture,
  createRng,
  smoothstep,
} from "../utils";

const YEAR_WIDTH = 10.2;
const STAGE_TOP = 0.66;

/** Local positions of the two sparkler braziers on the stage. z is relative to SET_Z[2]. */
export const MIDNIGHT_FOUNTAINS: ReadonlyArray<readonly [number, number, number]> = [
  [-7.45, 1.34, 3.0],
  [7.45, 1.34, 3.0],
];

const FONT = new FontLoader().parse(fontJson as unknown as FontData);

interface YearText {
  geometry: THREE.BufferGeometry;
  width: number;
  height: number;
  depth: number;
}

function createYearGeometry(year: number): YearText {
  const geometry = new TextGeometry(String(year), {
    font: FONT,
    size: 1,
    depth: 0.26,
    curveSegments: 7,
    bevelEnabled: true,
    bevelThickness: 0.026,
    bevelSize: 0.018,
    bevelSegments: 3,
  });

  geometry.computeBoundingBox();
  const first = geometry.boundingBox;
  if (!first) throw new Error("Unable to measure year geometry");
  const rawWidth = first.max.x - first.min.x;
  const scale = YEAR_WIDTH / rawWidth;
  geometry.scale(scale, scale, scale);

  geometry.computeBoundingBox();
  const second = geometry.boundingBox;
  if (!second) throw new Error("Unable to measure scaled year geometry");
  geometry.translate(
    -(second.min.x + second.max.x) / 2,
    -(second.min.y + second.max.y) / 2,
    -(second.min.z + second.max.z) / 2,
  );
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (!box) throw new Error("Unable to measure centred year geometry");

  const width = box.max.x - box.min.x;
  const height = box.max.y - box.min.y;
  const depth = box.max.z - box.min.z;

  // Warm metal gradient: deep antique gold at the bottom, champagne at the top,
  // and a little extra light picked up on the front faces.
  const position = geometry.getAttribute("position");
  const colors = new Float32Array(position.count * 3);
  const low = new THREE.Color(0xd8a457);
  const mid = new THREE.Color(0xf6cd83);
  const high = new THREE.Color(0xfff3d6);
  const scratch = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const yT = clamp01((position.getY(i) - box.min.y) / (height || 1));
    const zT = clamp01((position.getZ(i) - box.min.z) / (depth || 1));
    const t = clamp01(yT * 0.86 + zT * 0.14);
    if (t < 0.55) scratch.copy(low).lerp(mid, smoothstep(0, 0.55, t));
    else scratch.copy(mid).lerp(high, smoothstep(0.55, 1, t));
    colors[i * 3] = scratch.r;
    colors[i * 3 + 1] = scratch.g;
    colors[i * 3 + 2] = scratch.b;
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  return { geometry, width, height, depth };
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

export function createMidnightSet(year: number): WorldSet {
  const group = new THREE.Group();
  const rng = createRng(303);
  const glowTexture = createGlowTexture();
  const haloTexture = createHaloTexture();
  const fadeTexture = createRadialFadeTexture();

  const gold = createGoldMaterial({ roughness: 0.2, emissiveIntensity: 0.35 });
  const stageMetal = createDarkMetal({ color: 0x0a1224, roughness: 0.28, clearcoat: 0.8 });
  const lineMaterial = new THREE.MeshBasicMaterial({
    color: PALETTE.goldBright,
    transparent: true,
    opacity: 0.26,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });

  // ----- soft-edged surround, then the stepped stage -----
  const surroundMaterial = new THREE.MeshStandardMaterial({
    color: 0x070e1c,
    metalness: 0.85,
    roughness: 0.24,
    envMapIntensity: 1.3,
    transparent: true,
    alphaMap: fadeTexture,
    depthWrite: false,
  });
  const surround = mesh(group, new THREE.CircleGeometry(16.4, 96), surroundMaterial, 0, -0.01, 0);
  surround.rotation.x = -Math.PI / 2;
  surround.renderOrder = -3;

  mesh(group, new THREE.CylinderGeometry(11.8, 12.05, 0.34, 96), stageMetal, 0, 0.17, 0);
  mesh(group, new THREE.CylinderGeometry(9.65, 9.86, 0.32, 96), stageMetal, 0, 0.5, 0);

  const stageTopMaterial = new THREE.MeshStandardMaterial({
    color: 0x080f1d,
    metalness: 0.88,
    roughness: 0.21,
    envMapIntensity: 1.45,
  });
  const stageTop = mesh(group, new THREE.CircleGeometry(9.64, 96), stageTopMaterial, 0, STAGE_TOP + 0.003, 0);
  stageTop.rotation.x = -Math.PI / 2;

  mesh(group, new THREE.TorusGeometry(9.68, 0.045, 10, 150), gold, 0, STAGE_TOP + 0.01, 0).rotation.x = Math.PI / 2;
  mesh(group, new THREE.TorusGeometry(11.82, 0.04, 10, 160), gold, 0, 0.345, 0).rotation.x = Math.PI / 2;
  mesh(group, new THREE.TorusGeometry(5.9, 0.02, 6, 140), lineMaterial, 0, STAGE_TOP + 0.012, 0).rotation.x = Math.PI / 2;
  mesh(group, new THREE.TorusGeometry(2.6, 0.016, 6, 120), lineMaterial, 0, STAGE_TOP + 0.012, 0).rotation.x = Math.PI / 2;

  // Radial gold inlays, like the marks on a giant clock dial.
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * TAU;
    const bar = mesh(group, new THREE.BoxGeometry(0.028, 0.006, 3.14), lineMaterial, 0, STAGE_TOP + 0.012, 0);
    bar.rotation.y = angle;
    bar.position.x = Math.sin(angle) * 7.65;
    bar.position.z = Math.cos(angle) * 7.65;
  }

  // Warm light pooling on the stage behind the year.
  const stageHalo = createGlowSprite(glowTexture, 0xffab5c, 0.2, 21, 8);
  stageHalo.position.set(0, 3.8, -4.2);
  group.add(stageHalo);

  const yearHalo = createGlowSprite(haloTexture, 0xffc07d, 0.32, 17, 6.6);
  yearHalo.position.set(0, 3.0, 0.2);
  group.add(yearHalo);

  // ----- the year itself -----
  const yearData = createYearGeometry(year);
  const yearMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    vertexColors: true,
    metalness: 1,
    roughness: 0.24,
    clearcoat: 0.8,
    clearcoatRoughness: 0.2,
    envMapIntensity: 1.7,
    emissive: new THREE.Color(0x7a4a15),
    emissiveIntensity: 0.52,
  });
  const yearMesh = new THREE.Mesh(yearData.geometry, yearMaterial);
  const yearBaseY = STAGE_TOP + 0.2 + yearData.height / 2;
  yearMesh.position.set(0, yearBaseY, 1.2);
  group.add(yearMesh);

  /* A thin, dim echo behind the numerals adds depth without stealing focus. */
  const echoMaterial = new THREE.MeshBasicMaterial({
    color: 0x3a2614,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const echo = new THREE.Mesh(yearData.geometry, echoMaterial);
  echo.position.set(0, yearBaseY + 0.02, -0.55);
  echo.scale.setScalar(1.012);
  group.add(echo);

  // ----- sparkler braziers -----
  const brazierMaterials: THREE.MeshBasicMaterial[] = [];
  for (const [x, , z] of MIDNIGHT_FOUNTAINS) {
    mesh(group, new THREE.CylinderGeometry(0.2, 0.32, 0.5, 24), stageMetal, x, STAGE_TOP + 0.25, z);
    mesh(group, new THREE.TorusGeometry(0.22, 0.035, 8, 28), gold, x, STAGE_TOP + 0.52, z).rotation.x = Math.PI / 2;
    const emberMaterial = new THREE.MeshBasicMaterial({ color: 0xffe2ae, toneMapped: false });
    brazierMaterials.push(emberMaterial);
    mesh(group, new THREE.SphereGeometry(0.15, 18, 12), emberMaterial, x, STAGE_TOP + 0.57, z);
    const flare = createGlowSprite(glowTexture, 0xffb566, 0.5, 1.7, 1.7);
    flare.position.set(x, STAGE_TOP + 0.62, z);
    group.add(flare);
  }

  // ----- drifting twinkles around the numerals -----
  const twinkles: Array<{ sprite: THREE.Sprite; x: number; y: number; z: number; phase: number; base: number }> = [];
  for (let i = 0; i < 9; i++) {
    const base = rng.range(0.3, 0.72);
    const sprite = createGlowSprite(glowTexture, rng.next() > 0.3 ? 0xffdca6 : 0xffb07a, base, 0.42);
    const x = rng.range(-6.2, 6.2);
    const y = rng.range(1.8, 6.4);
    const z = rng.range(0.6, 3.0);
    sprite.position.set(x, y, z);
    group.add(sprite);
    twinkles.push({ sprite, x, y, z, phase: rng.next() * TAU, base });
  }

  // ----- lighting for the stage -----
  const keyLight = new THREE.PointLight(0xffc78d, 120, 38, 2);
  keyLight.position.set(-1.0, 8.0, 9.5);
  group.add(keyLight);

  const footLight = new THREE.PointLight(0xff9d65, 46, 22, 2);
  footLight.position.set(0, 1.5, 4.4);
  group.add(footLight);

  const coolRim = new THREE.PointLight(0x7c9bff, 34, 26, 2);
  coolRim.position.set(4.5, 4.2, -6.5);
  group.add(coolRim);

  return {
    group,
    update({ time, wish }: SetContext) {
      yearMesh.position.y = yearBaseY + Math.sin(time * 0.55) * 0.045;
      yearMesh.rotation.y = Math.sin(time * 0.31) * 0.024;
      echo.position.y = yearMesh.position.y + 0.02;
      echo.rotation.y = yearMesh.rotation.y;

      yearHalo.material.opacity = 0.28 + Math.sin(time * 0.65) * 0.035 + wish * 0.22;
      stageHalo.material.opacity = 0.18 + Math.sin(time * 0.48 + 1.2) * 0.02 + wish * 0.1;
      keyLight.intensity = 120 * (1 + Math.sin(time * 2.4) * 0.035 + wish * 0.35);
      footLight.intensity = 46 * (1 + Math.sin(time * 3.1 + 0.6) * 0.05 + wish * 0.2);
      lineMaterial.opacity = 0.23 + Math.sin(time * 0.8) * 0.035 + wish * 0.12;
      for (const material of brazierMaterials) {
        material.color.setRGB(1, 0.82 + Math.sin(time * 8.0) * 0.05, 0.58 + Math.sin(time * 11.0) * 0.06);
      }

      for (const twinkle of twinkles) {
        const pulse = 0.55 + 0.45 * Math.sin(time * (0.9 + twinkle.phase * 0.13) + twinkle.phase);
        twinkle.sprite.position.set(
          twinkle.x + Math.sin(time * 0.3 + twinkle.phase) * 0.3,
          twinkle.y + Math.cos(time * 0.26 + twinkle.phase) * 0.28,
          twinkle.z,
        );
        twinkle.sprite.material.opacity = twinkle.base * (0.35 + 0.65 * pulse);
        twinkle.sprite.scale.setScalar(0.3 + 0.26 * pulse);
      }
    },
  };
}
