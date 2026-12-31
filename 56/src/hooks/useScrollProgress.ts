import { useEffect, useState } from "react";

/**
 * Reads the story's scroll progress once per frame (never per scroll event).
 * 0 is the top of the tale, 1 is the final page.
 */
export function useScrollProgress() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let raf = 0;
    let last = -1;

    const measure = () => {
      raf = 0;
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const next = Math.min(1, Math.max(0, window.scrollY / max));
      if (Math.abs(next - last) > 0.0004) {
        last = next;
        setProgress(next);
      }
    };

    const request = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", request, { passive: true });
    window.addEventListener("orientationchange", request, { passive: true });

    return () => {
      window.removeEventListener("scroll", request);
      window.removeEventListener("resize", request);
      window.removeEventListener("orientationchange", request);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return progress;
}
