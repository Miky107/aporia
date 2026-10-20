import { TEXT_RULES } from "@aporia/core/generated";
import type { Matcher } from "./aho-corasick.js";
import { SentenceSplitter } from "./sentences.js";

export const FIG_MARKER = /\[\[fig(?::(\d+))?\]\]/;

export interface GatedSentence {
  readonly text: string;
  /** Present when the sentence carries a `[[fig]]` / `[[fig:N]]` marker still to be resolved. */
  readonly marker?: { readonly figNumber?: number | undefined };
}

export type GateDrop = "verdict" | "after_question" | "max_sentences";

export interface GateStats {
  readonly dropped: readonly GateDrop[];
  readonly released: number;
}

export interface SentenceGateOptions {
  readonly verdict: Matcher;
  readonly maxSentences?: number;
}

const cutAtQuestion = (s: string): string => {
  const at = s.indexOf("?");
  return at < 0 ? s : s.slice(0, at + 1);
};

export function markerOf(text: string): GatedSentence["marker"] {
  const m = FIG_MARKER.exec(text);
  if (!m) return undefined;
  return m[1] === undefined ? {} : { figNumber: Number(m[1]) };
}

/**
 * Deterministic sentence gate (R-07 §5): verdict sentences are dropped, the text is cut after the first question and capped
 * to `maxSentences`. Pure: same chunks in, same sentences out, so live and replay agree.
 */
export class SentenceGate {
  private readonly splitter = new SentenceSplitter();
  private readonly drops: GateDrop[] = [];
  private released = 0;
  private closed = false;
  private readonly cap: number;

  constructor(private readonly options: SentenceGateOptions) {
    this.cap = options.maxSentences ?? TEXT_RULES.maxSentences;
  }

  feed(chunk: string): GatedSentence[] {
    return this.admit(this.splitter.push(chunk));
  }

  end(): GatedSentence[] {
    return this.admit(this.splitter.flush());
  }

  get stats(): GateStats {
    return { dropped: [...this.drops], released: this.released };
  }

  private admit(sentences: readonly string[]): GatedSentence[] {
    const out: GatedSentence[] = [];
    for (const raw of sentences) {
      const sentence = this.admitOne(raw);
      if (sentence) out.push(sentence);
    }
    return out;
  }

  private admitOne(raw: string): GatedSentence | undefined {
    if (this.closed) { this.drop("after_question"); return; }
    if (this.released >= this.cap) { this.drop("max_sentences"); return; }
    if (this.options.verdict.first(raw) !== undefined) { this.drop("verdict"); return; }
    const text = cutAtQuestion(raw);
    this.closed = text !== raw || raw.includes("?");
    this.released += 1;
    const marker = markerOf(text);
    return marker ? { text, marker } : { text };
  }

  private drop(why: GateDrop): undefined {
    this.drops.push(why);
    return undefined;
  }
}
