export const TOTAL_ACTS = 5;

/** Scroll to a chapter's waypoint. Chapter 0 is the hero; chapter 4 is the last page. */
export function scrollToAct(index: number, smooth = true) {
  const target = Math.min(TOTAL_ACTS - 1, Math.max(0, index));
  const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const top = max * (target / (TOTAL_ACTS - 1));
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top, behavior: smooth && !reduce ? "smooth" : "auto" });
}
