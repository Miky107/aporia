const OPEN = "<think>";
const CLOSE = "</think>";

export interface ThinkSplit { readonly visible: string; readonly reasoningChars: number }

export interface ThinkFilter {
  push(text: string): ThinkSplit;
  flush(): ThinkSplit;
}

/** Longest suffix of `text` that is a proper prefix of `tag` (so a split tag is held back). Linear in the tag length. */
function heldSuffix(text: string, tag: string): number {
  for (let n = Math.min(tag.length - 1, text.length); n > 0; n -= 1) if (text.endsWith(tag.slice(0, n))) return n;
  return 0;
}

/**
 * Streaming `<think>...</think>` stripper for models whose reasoning format is `inline-think-tags`.
 * Single pass, O(n); only a partial tag (< 8 chars) is ever buffered. Reasoning text is counted, never forwarded.
 */
export function createThinkFilter(): ThinkFilter {
  let inside = false;
  let held = "";

  const consume = (input: string): ThinkSplit => {
    const text = held + input;
    held = "";
    let pos = 0;
    let visible = "";
    let chars = 0;
    for (;;) {
      const tag = inside ? CLOSE : OPEN;
      const at = text.indexOf(tag, pos);
      const end = at >= 0 ? at : text.length - heldSuffix(text.slice(pos), tag);
      if (inside) chars += end - pos;
      else visible += text.slice(pos, end);
      if (at < 0) {
        held = text.slice(end);
        return { visible, reasoningChars: chars };
      }
      pos = at + tag.length;
      inside = !inside;
    }
  };

  return {
    push: consume,
    flush: () => {
      const tail = held;
      held = "";
      return inside ? { visible: "", reasoningChars: tail.length } : { visible: tail, reasoningChars: 0 };
    },
  };
}
