/**
 * SCENES §4.1 limits of one illustration. Core rejects a spec past any of them (`illustration-within-limits`), so the
 * model can fix it; the renderer checks them again as a guard and degrades to the parts table if one still gets through.
 */
export const ILLUSTRATION_LIMITS = Object.freeze({
  /** Parts in total, every group's children counted. */
  maxParts: 150,
  /** Levels that groups nest below the top. */
  maxDepth: 4,
  /** Characters of path data across all parts. */
  maxPathChars: 60_000,
  /** What path data may hold: the drawing commands and numbers, so no URLs, no styles, nothing executable. */
  pathData: /^[MLHVCSQTAZmlhvcsqtaz\d\s.,eE+-]*$/,
});
