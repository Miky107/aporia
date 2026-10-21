import {
  flag,
  pass,
  type GuardResult,
  type StreamGuard,
  type StreamGuardState,
} from "@aporia/guardrails";
import type { Matcher } from "./aho-corasick.js";
import { SentenceGate, type GateDrop } from "./sentence-gate.js";
import { exceedsWordCap } from "./word-cap.js";

/** Separates the sentences a single `feed`/`end` releases inside `GuardResult.value`. */
export const SENTENCE_SEPARATOR = "\n";

export const SENTENCE_GATE_ID = "TUTOR.sentence-gate";

export interface SentenceGateGuardOptions {
  readonly verdict: Matcher;
  readonly maxWords?: number;
  readonly maxSentences?: number;
}

const reasonsOf = (drops: readonly GateDrop[], capped: boolean): string[] => [
  ...drops.map((d) => `dropped:${d}`),
  ...(capped ? ["word_cap"] : []),
];

class GateState implements StreamGuardState {
  private readonly gate: SentenceGate;
  private seen = 0;

  constructor(private readonly options: SentenceGateGuardOptions) {
    this.gate = new SentenceGate({
      verdict: options.verdict,
      ...(options.maxSentences === undefined ? {} : { maxSentences: options.maxSentences }),
    });
  }

  feed(chunk: string): GuardResult<string> {
    return this.result(this.gate.feed(chunk).map((s) => s.text));
  }

  end(): GuardResult<string> {
    return this.result(this.gate.end().map((s) => s.text));
  }

  private result(released: readonly string[]): GuardResult<string> {
    const drops = this.gate.stats.dropped.slice(this.seen);
    this.seen += drops.length;
    const long = released.some((s) => exceedsWordCap(s, this.options.maxWords));
    const reasons = reasonsOf(drops, long);
    const value = released.join(SENTENCE_SEPARATOR);
    return reasons.length === 0 ? pass(value) : flag(value, { reasons });
  }
}

/**
 * The tutor's sentence gate as a guardrails `StreamGuard` (R-07 §5): verdict-lexicon drop, cut after the first question,
 * sentence cap, and a flag (never a rewrite) for sentences over the words-per-sentence cap. Nothing is held back: a
 * sentence is released the moment its end is certain, exactly as written, and the answer-leak guard then judges each
 * released sentence before it is spoken.
 */
export function sentenceGateGuard(options: SentenceGateGuardOptions): StreamGuard {
  return { id: SENTENCE_GATE_ID, holdBack: 0, start: () => new GateState(options) };
}

export const sentencesOf = (value: string): string[] =>
  value.split(SENTENCE_SEPARATOR).filter((s) => s !== "");
