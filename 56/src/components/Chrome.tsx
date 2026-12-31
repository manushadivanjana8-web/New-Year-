import { ACT_LABELS } from "@/constants";
import { scrollToAct, TOTAL_ACTS } from "@/lib/scrollToAct";
import type { SceneApi } from "@/three/types";
import { CloseIcon, MouseIcon, OrbitIcon, ResetIcon, SparkleIcon } from "./icons";

interface ChromeProps {
  progress: number;
  api: SceneApi | null;
  isTouch: boolean;
  exploring: boolean;
  onToggleExplore: () => void;
}

export function Chrome({ progress, api, isTouch, exploring, onToggleExplore }: ChromeProps) {
  const active = Math.min(TOTAL_ACTS - 1, Math.max(0, Math.round(progress * (TOTAL_ACTS - 1))));
  const hintOpacity = Math.min(1, Math.max(0, (progress - 0.06) / 0.07));

  return (
    <>
      <div className="ny-top-scrim" aria-hidden="true" />

      <header className="nav">
        <div className="brand">
          <span className="brand__mark" aria-hidden="true">
            <SparkleIcon />
          </span>
          <span className="brand__word">Nocturne</span>
          <span className="brand__sub">A New Year Story</span>
        </div>
        <div className="nav__actions">
          <button
            type="button"
            className="nav-btn"
            onClick={() => api?.resetView()}
            disabled={!api}
            aria-label="Reset the three-dimensional view"
          >
            <ResetIcon />
            <span>Reset view</span>
          </button>
        </div>
      </header>

      <aside className="rail" aria-label="Story chapters">
        <span className="rail__count" aria-hidden="true">
          {String(active + 1).padStart(2, "0")} <span>/ 05</span>
        </span>
        <div className="rail__list">
          {ACT_LABELS.map((label, index) => {
            const current = index === active;
            return (
              <button
                key={label}
                type="button"
                className={`rail__item${current ? " is-active" : ""}`}
                onClick={() => scrollToAct(index)}
                aria-label={`Go to chapter ${index + 1} of ${TOTAL_ACTS}: ${label}`}
                aria-current={current ? "step" : undefined}
              >
                <span className="rail__num" aria-hidden="true">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="rail__tick" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </aside>

      <div className="hint-dock" style={{ opacity: hintOpacity }} aria-hidden="true">
        <span className="hint">
          <OrbitIcon className="hint__icon" />
          <span>Drag to look around</span>
        </span>
        <span className="hint__divider" />
        <span className="hint">
          <MouseIcon className="hint__icon" />
          <span>Scroll to travel</span>
        </span>
      </div>

      {isTouch ? (
        <button
          type="button"
          className="explore-pill"
          onClick={onToggleExplore}
          aria-pressed={exploring}
          aria-label={exploring ? "Leave 3D explore mode and return to the story" : "Explore the scene in 3D"}
        >
          {exploring ? <CloseIcon /> : <OrbitIcon />}
          <span>{exploring ? "Back to story" : "Explore in 3D"}</span>
        </button>
      ) : null}

      <div className="top-progress" aria-hidden="true">
        <div className="top-progress__fill" style={{ width: `${progress * 100}%` }} />
      </div>
    </>
  );
}
