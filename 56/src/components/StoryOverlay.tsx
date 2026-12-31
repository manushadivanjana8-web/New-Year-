import type { ReactNode } from "react";
import { ACT_LABELS, NEXT_YEAR } from "@/constants";
import { scrollToAct, TOTAL_ACTS } from "@/lib/scrollToAct";
import { ArrowDownIcon, SparkleIcon } from "./icons";

interface StoryOverlayProps {
  progress: number;
  hidden: boolean;
  wished: boolean;
  onWish: () => void;
}

interface ActLayerProps {
  index: number;
  progress: number;
  hidden: boolean;
  side: "left" | "right";
  variant?: "default" | "hero" | "final";
  children: (focusable: boolean) => ReactNode;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

function smooth(edge0: number, edge1: number, value: number) {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Every act owns one viewport. Its copy is fully present around the matching
 * camera waypoint, then dissolves away before the next waypoint arrives.
 */
function ActLayer({ index, progress, hidden, side, variant = "default", children }: ActLayerProps) {
  const center = index / (TOTAL_ACTS - 1);
  const distance = Math.abs(progress - center);
  const base = 1 - smooth(0.075, 0.125, distance);
  const opacity = hidden ? 0 : clamp01(base);
  const offset = hidden ? 0 : Math.max(-30, Math.min(30, (progress - center) * -260));
  const visible = opacity > 0.004;
  const focusable = opacity > 0.55;

  const classes = ["act", `act--${side}`];
  if (variant === "hero") classes.push("act--hero");

  return (
    <article
      className={classes.join(" ")}
      style={{
        opacity,
        transform: `translate3d(0, ${offset.toFixed(2)}px, 0)`,
        visibility: visible ? "visible" : "hidden",
      }}
      aria-hidden={!focusable}
    >
      <div className={`copy${variant === "hero" ? " copy--hero" : ""}${variant === "final" ? " copy--final" : ""}`}>
        {children(focusable)}
      </div>
    </article>
  );
}

function chapterLabel(index: number) {
  return `${String(index).padStart(2, "0")} — ${ACT_LABELS[index]}`;
}

export function StoryOverlay({ progress, hidden, wished, onWish }: StoryOverlayProps) {
  return (
    <main className="overlay" aria-label={`Nocturne, a New Year story for ${NEXT_YEAR}`}>
      {/* 00 — Hero */}
      <ActLayer index={0} progress={progress} hidden={hidden} side="left" variant="hero">
        {(focusable) => (
          <>
            <p className="eyebrow">
              <span>A new year story</span>
              <SparkleIcon className="sparkle" />
            </p>
            <h1 className="display display--hero">
              <span className="display__line">One year ends.</span>
              <span className="display__line">
                <em>Another begins.</em>
              </span>
            </h1>
            <p className="lede">A quiet midnight journey through the hours, the wishes, and the light ahead.</p>
            <div className="actions">
              <button
                type="button"
                className="btn btn--gold"
                onClick={() => scrollToAct(1)}
                tabIndex={focusable ? 0 : -1}
              >
                <span>Begin the journey</span>
                <span className="btn__icon" aria-hidden="true">
                  <ArrowDownIcon />
                </span>
              </button>
            </div>
            <p className="hero__note">An interactive story in three dimensions.</p>
            <div className="hero__cue" aria-hidden="true">
              <span className="scroll-cue__track">
                <span className="scroll-cue__dot" />
              </span>
              <span>Scroll to travel</span>
            </div>
          </>
        )}
      </ActLayer>

      {/* 01 — The final hours */}
      <ActLayer index={1} progress={progress} hidden={hidden} side="left">
        {(focusable) => (
          <>
            <p className="eyebrow">{chapterLabel(1)}</p>
            <h2 className="display">
              <span className="display__line">The last hours,</span>
              <span className="display__line">
                <em>held in gold.</em>
              </span>
            </h2>
            <p className="body">
              The hands keep their patient rhythm. Somewhere between now and midnight, we find a moment to look back
              — and to light the way forward.
            </p>
            <p className="caption" aria-hidden={!focusable}>
              In the hush before midnight, even time seems to glow.
            </p>
            {focusable ? null : <span className="sr-only">Scroll on to the next chapter.</span>}
          </>
        )}
      </ActLayer>

      {/* 02 — The lanterns */}
      <ActLayer index={2} progress={progress} hidden={hidden} side="right">
        {(focusable) => (
          <>
            <p className="eyebrow">{chapterLabel(2)}</p>
            <h2 className="display">
              <span className="display__line">Send a little light</span>
              <span className="display__line">
                <em>skyward.</em>
              </span>
            </h2>
            <p className="body">
              Every lantern carries a hope too quiet to say aloud. Watch them rise — unhurried, unafraid, turning the
              dark into a constellation.
            </p>
            <p className="caption" aria-hidden={!focusable}>
              A constellation of quiet hopes.
            </p>
          </>
        )}
      </ActLayer>

      {/* 03 — Midnight */}
      <ActLayer index={3} progress={progress} hidden={hidden} side="left">
        {(focusable) => (
          <>
            <p className="eyebrow">{chapterLabel(3)}</p>
            <h2 className="display">
              <span className="display__line">And just like that,</span>
              <span className="display__line">
                <em>the sky answers.</em>
              </span>
            </h2>
            <p className="body">
              No resolutions yet. Only the bright, generous noise of possibility — gold and coral across the dark.
              Raise a glass to everything still unwritten.
            </p>
            <p className="caption" aria-hidden={!focusable}>
              The year turns. The sky has room.
            </p>
          </>
        )}
      </ActLayer>

      {/* 04 — First light */}
      <ActLayer index={4} progress={progress} hidden={hidden} side="left" variant="final">
        {(focusable) => (
          <>
            <p className="eyebrow">{`${chapterLabel(4)} · ${NEXT_YEAR}`}</p>
            <h2 className="display">
              <span className="display__line">Here&rsquo;s to</span>
              <span className="display__line">
                <em>what comes next.</em>
              </span>
            </h2>
            <p className="body">
              May it be softer than you expect and brighter than you remember. The year is not promised — it is
              unwritten. Make a little room for wonder.
            </p>
            <div className="actions actions--wish">
              <button
                type="button"
                className={`btn btn--wish${wished ? " is-sent" : ""}`}
                onClick={onWish}
                tabIndex={focusable ? 0 : -1}
                aria-label={wished ? "Send another wish skyward" : "Make a wish and send it skyward"}
              >
                <span>{wished ? "Wish sent skyward" : "Make a wish"}</span>
                <SparkleIcon className="sparkle" />
              </button>
              <span className="wish-note" role="status">
                {wished ? "Look up — the sky is listening." : "A tiny spark for whatever you’re hoping for."}
              </span>
            </div>
            <p className="credit">Nocturne · A New Year story for {NEXT_YEAR}</p>
          </>
        )}
      </ActLayer>
    </main>
  );
}
