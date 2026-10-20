const TERMINATORS = new Set([".", "!", "?", "…"]);
const CLOSERS = new Set(['"', "'", ")", "”", "»", "]"]);
const ABBREVIATIONS = new Set(["fig", "figs", "ej", "p", "pp", "vs", "cf", "no", "n"]);

const lastWord = (s: string): string => /([\p{L}]+)$/u.exec(s)?.[1]?.toLowerCase() ?? "";

/** True when the terminator at `i` is a real sentence end (not "Fig. 3" nor "3.5"). */
function endsSentence(text: string, i: number): boolean {
  if (!TERMINATORS.has(text.charAt(i))) return false;
  if (text.charAt(i) === "." && ABBREVIATIONS.has(lastWord(text.slice(0, i)))) return false;
  return true;
}

/** Index just after the first sentence boundary in `text`, or -1 when none is certain yet. */
export function firstBoundary(text: string, final: boolean): number {
  for (let i = 0; i < text.length; i += 1) {
    if (!endsSentence(text, i)) continue;
    let end = i + 1;
    while (TERMINATORS.has(text.charAt(end)) || CLOSERS.has(text.charAt(end))) end += 1;
    const after = text.charAt(end);
    if (after === "" && !final) return -1;
    if (after === "" || /\s/.test(after)) return end;
  }
  return -1;
}

/** Incremental sentence splitter: `push` releases only sentences whose end is certain. */
export class SentenceSplitter {
  private buffer = "";

  push(chunk: string): string[] {
    this.buffer += chunk;
    return this.drain(false);
  }

  flush(): string[] {
    return this.drain(true);
  }

  private drain(final: boolean): string[] {
    const out: string[] = [];
    for (let end = firstBoundary(this.buffer, final); end > 0; end = firstBoundary(this.buffer, final)) {
      out.push(this.buffer.slice(0, end).trim());
      this.buffer = this.buffer.slice(end).trimStart();
    }
    if (final && this.buffer.trim() !== "") out.push(this.buffer.trim());
    if (final) this.buffer = "";
    return out.filter((s) => s !== "");
  }
}

export function splitSentences(text: string): string[] {
  const splitter = new SentenceSplitter();
  return [...splitter.push(text), ...splitter.flush()];
}
