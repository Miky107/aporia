// Constructors for GuardResult so guards stay declarative.
import type { FallbackKind, GuardResult, Verdict } from "./types.js";
import type { MetricSample } from "./metrics.js";

const NONE: readonly never[] = [];

export interface ResultOptions {
  readonly reasons?: readonly string[];
  readonly metrics?: readonly MetricSample[];
  readonly fallback?: FallbackKind;
}

function make<T>(verdict: Verdict, value: T, opts: ResultOptions): GuardResult<T> {
  const base = { verdict, value, reasons: opts.reasons ?? NONE, metrics: opts.metrics ?? NONE };
  return opts.fallback === undefined ? base : { ...base, fallback: opts.fallback };
}

export const pass = <T>(value: T, opts: ResultOptions = {}): GuardResult<T> => make("pass", value, opts);
export const flag = <T>(value: T, opts: ResultOptions = {}): GuardResult<T> => make("flag", value, opts);
export const block = <T>(value: T, opts: ResultOptions = {}): GuardResult<T> => make("block", value, opts);

const RANK: Record<Verdict, number> = { pass: 0, flag: 1, block: 2 };

export function worstVerdict(a: Verdict, b: Verdict): Verdict {
  return RANK[a] >= RANK[b] ? a : b;
}

/** Picks `pass` or `flag` depending on whether any reason was produced. */
export function flagIf<T>(value: T, reasons: readonly string[], opts: Omit<ResultOptions, "reasons"> = {}): GuardResult<T> {
  return reasons.length === 0 ? pass(value, opts) : flag(value, { ...opts, reasons });
}
