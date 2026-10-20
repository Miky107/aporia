const ELLIPSIS = "…";

/** O(n) Text cut to at most `max` characters, ending in an ellipsis when it was shortened. */
export function ellipsize(text: string, max: number): string {
  const limit = Math.max(Math.floor(max), 0);
  if (text.length <= limit) return text;
  return limit <= 1 ? ELLIPSIS.slice(0, limit) : `${text.slice(0, limit - 1).trimEnd()}${ELLIPSIS}`;
}

/** O(n) Characters of the given average width that fit a pixel width. */
export const charsFitting = (width: number, charWidth: number): number => Math.max(Math.floor(width / charWidth), 0);

function pushWord(lines: string[], word: string, max: number): void {
  const last = lines.at(-1);
  if (last !== undefined && last.length + 1 + word.length <= max) lines[lines.length - 1] = `${last} ${word}`;
  else lines.push(word);
}

/** O(n) Greedy word wrap into at most `maxLines` lines of `max` characters; the last line carries the ellipsis. */
export function wrapLines(text: string, max: number, maxLines: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/).filter((w) => w !== "")) pushWord(lines, word, max);
  if (lines.length <= maxLines) return lines.map((l) => ellipsize(l, max));
  const kept = lines.slice(0, Math.max(maxLines, 0));
  const tail = lines.slice(Math.max(maxLines, 0) - 1).join(" ");
  return [...kept.slice(0, -1), ellipsize(tail, max)].filter((l) => l !== "");
}
