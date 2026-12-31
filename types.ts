import type * as THREE from "three";

export interface SetContext {
  /** Seconds since the scene started. */
  time: number;
  /** Clamped delta time for this frame. */
  dt: number;
  /** Page scroll progress, 0 → 1. */
  progress: number;
  /** Continuous act position, 0 → 4. */
  act: number;
  /** True for narrow / portrait viewports. */
  compact: boolean;
  /** Decaying burst, 1 right after a wish is made. */
  wish: number;
  /** Pixels per world unit at one metre, used for point-sprite sizing. */
  uScale: number;
}

export interface WorldSet {
  group: THREE.Group;
  update: (ctx: SetContext) => void;
}

export type SceneApi = {
  setOrbitEnabled: (enabled: boolean) => void;
  resetView: () => void;
  makeWish: () => void;
};
