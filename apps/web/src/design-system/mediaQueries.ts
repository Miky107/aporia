/** Below this width the map rail is a bottom sheet; matches the 640px breakpoint of the CSS. */
export const SHEET_QUERY = "(max-width: 640px)";
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/** Whether a media query matches. False when matchMedia is missing, as in jsdom. */
export function matchesQuery(query: string): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia(query).matches;
}
