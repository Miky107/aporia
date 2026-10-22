import type { Tone } from "../shared/tones.js";
import type { Span } from "./spans.js";

/** Role -> style cycle; dash patterns carry the role without relying on colour. */
const STYLES = [
  { tone: "accent", dash: undefined },
  { tone: "tension", dash: "5 2" },
  { tone: "ink", dash: "1.5 2" },
] as const;

const TONES: ReadonlySet<string> = new Set(["accent", "tension", "muted", "ink"]);

/** The tone and underline dash of a span: its authored tone if any, else its role's place in the cycle. */
export function styleOf(
  span: Span,
  roles: readonly string[],
): { tone: Tone; dash: string | undefined } {
  const cycled = STYLES[Math.max(roles.indexOf(span.role), 0) % STYLES.length] ?? STYLES[0];
  return TONES.has(span.tone) ? { tone: span.tone as Tone, dash: cycled.dash } : cycled;
}
