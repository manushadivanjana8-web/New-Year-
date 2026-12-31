import { memo, useEffect, useRef } from "react";
import { NewYearScene } from "@/three/NewYearScene";
import type { SceneApi } from "@/three/types";

interface SceneLayerProps {
  onReady: (api: SceneApi | null) => void;
  interactive: boolean;
  wishSignal: number;
}

/**
 * The WebGL canvas lives in its own memoized component so that story overlay
 * progress updates never re-render the 3D scene.
 */
export const SceneLayer = memo(function SceneLayer({ onReady, interactive, wishSignal }: SceneLayerProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<NewYearScene | null>(null);
  const onReadyRef = useRef(onReady);
  const lastWishRef = useRef(wishSignal);
  onReadyRef.current = onReady;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let scene: NewYearScene | null = null;
    try {
      scene = new NewYearScene(host, { orbitEnabled: interactive });
    } catch (error) {
      console.error("Unable to start the three-dimensional scene.", error);
      return;
    }

    sceneRef.current = scene;
    onReadyRef.current(scene);

    return () => {
      sceneRef.current = null;
      scene?.dispose();
      onReadyRef.current(null);
    };
    // The scene is created once; later prop changes are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    sceneRef.current?.setOrbitEnabled(interactive);
  }, [interactive]);

  useEffect(() => {
    if (wishSignal !== lastWishRef.current) {
      lastWishRef.current = wishSignal;
      sceneRef.current?.makeWish();
    }
  }, [wishSignal]);

  return <div ref={hostRef} className={`scene-layer${interactive ? " scene-layer--interactive" : ""}`} />;
});
