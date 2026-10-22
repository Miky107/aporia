// The short part of a mode's playbook an agent needs when the mode changes mid-project: its stance, typical moves and what
// progress means there. The whole playbook was read at the start; a switch does not send it again.
import type { Mode, ModeChange } from "./types.js";

/** Header lines of a mode playbook that a switch repeats, in this order. */
const HEADER_KEYS = ["Core question:", "Stance:", "Typical moves:"] as const;
const PROGRESS_HEADING = "## Progress";

/** The body of one `## ` section, up to the next heading. */
function sectionBody(markdown: string, heading: string): string[] {
  const lines = markdown.split("\n");
  const start = lines.findIndex((line) => line.trim() === heading);
  if (start < 0) return [];
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.startsWith("#"));
  return (end < 0 ? rest : rest.slice(0, end)).map((line) => line.trim()).filter(Boolean);
}

/** The stance, typical moves and progress of a mode playbook, as a few lines. */
export function playbookDelta(markdown: string): string[] {
  const lines = markdown.split("\n").map((line) => line.trim());
  const header = HEADER_KEYS.flatMap((key) => lines.filter((line) => line.startsWith(key)));
  const progress = sectionBody(markdown, PROGRESS_HEADING);
  return [...header, ...(progress.length === 0 ? [] : [`Progress here: ${progress.join(" ")}`])];
}

/** What the record result says after a switch: the new mode, that it stays internal, and its delta. */
export function switchText(change: ModeChange, playbook: (mode: Mode) => string): string {
  const was = change.from === undefined ? "" : ` (was ${change.from})`;
  return [
    `Mode is now ${change.mode}${was}. It is internal: never name it to the person or ask which mode; only your stance changes.`,
    ...playbookDelta(playbook(change.mode)),
  ].join("\n");
}
