// Extraction of the first balanced JSON object from prose (OUT-01). Hand-written scanner, O(n), no regex.
export interface Extracted {
  readonly json: string;
  readonly start: number;
  readonly end: number;
}

interface ScanState {
  depth: number;
  inString: boolean;
  escaped: boolean;
}

function advance(s: ScanState, ch: string): void {
  if (s.inString) {
    if (s.escaped) s.escaped = false;
    else if (ch === "\\") s.escaped = true;
    else if (ch === '"') s.inString = false;
    return;
  }
  if (ch === '"') s.inString = true;
  else if (ch === "{") s.depth++;
  else if (ch === "}") s.depth--;
}

/** Returns the first top-level `{...}` whose braces balance (strings and escapes respected), or undefined. */
export function extractFirstObject(text: string): Extracted | undefined {
  const start = text.indexOf("{");
  if (start < 0) return undefined;
  const s: ScanState = { depth: 0, inString: false, escaped: false };
  for (let i = start; i < text.length; i++) {
    advance(s, text.charAt(i));
    if (s.depth === 0 && !s.inString) return { json: text.slice(start, i + 1), start, end: i + 1 };
  }
  return undefined;
}
