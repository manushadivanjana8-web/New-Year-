import { useCallback, useEffect, useRef, useState } from "react";
import { Chrome } from "@/components/Chrome";
import { SceneLayer } from "@/components/SceneLayer";
import { StoryOverlay } from "@/components/StoryOverlay";
import { useScrollProgress } from "@/hooks/useScrollProgress";
import type { SceneApi } from "@/three/types";

function prefersCoarsePointer() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(hover: none), (pointer: coarse)").matches;
}

export default function App() {
  const progress = useScrollProgress();
  const [api, setApi] = useState<SceneApi | null>(null);
  const [isTouch] = useState(prefersCoarsePointer);
  const [orbitEnabled, setOrbitEnabled] = useState(() => !prefersCoarsePointer());
  const [wishSignal, setWishSignal] = useState(0);
  const [wished, setWished] = useState(false);
  const wishTimeout = useRef<number | null>(null);

  const exploring = isTouch && orbitEnabled;

  useEffect(
    () => () => {
      if (wishTimeout.current !== null) window.clearTimeout(wishTimeout.current);
    },
    [],
  );

  const handleWish = useCallback(() => {
    setWishSignal((value) => value + 1);
    setWished(true);
    if (wishTimeout.current !== null) window.clearTimeout(wishTimeout.current);
    wishTimeout.current = window.setTimeout(() => {
      setWished(false);
      wishTimeout.current = null;
    }, 3800);
  }, []);

  const toggleExplore = useCallback(() => {
    setOrbitEnabled((value) => !value);
  }, []);

  return (
    <div className={`ny-root${exploring ? " ny-root--exploring" : ""}`}>
      <div className="ny-backdrop" aria-hidden="true" />

      <SceneLayer onReady={setApi} interactive={orbitEnabled} wishSignal={wishSignal} />

      <div className="ny-vignette" aria-hidden="true" />
      <div className="ny-grain" aria-hidden="true" />
      <div className="ny-scrim-mobile" aria-hidden="true" />

      <StoryOverlay progress={progress} hidden={exploring} wished={wished} onWish={handleWish} />

      <Chrome
        progress={progress}
        api={api}
        isTouch={isTouch}
        exploring={exploring}
        onToggleExplore={toggleExplore}
      />

      {/* This invisible spacer gives the page its five viewports of scroll. */}
      <div className="ny-spacer" aria-hidden="true" />
    </div>
  );
}
