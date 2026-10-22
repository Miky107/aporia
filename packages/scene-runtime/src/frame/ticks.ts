import type { Pair } from "../props/read.js";
import type { ScaleKind } from "./scale.js";

const NICE_STEPS: readonly number[] = [1, 2, 2.5, 5, 10];

/** Smallest "nice" step (1, 2, 2.5, 5 x 10^k) giving at most `target` intervals. */
export function niceStep(span: number, target: number): number {
  const raw = span / Math.max(target, 1);
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const factor = NICE_STEPS.find((candidate) => candidate * magnitude >= raw) ?? 10;
  return factor * magnitude;
}

const clean = (value: number): number => Number(value.toPrecision(12));

function linearTicks([lo, hi]: Pair, target: number): number[] {
  const step = niceStep(hi - lo, target);
  const first = Math.ceil(lo / step - 1e-9);
  const last = Math.floor(hi / step + 1e-9);
  return Array.from({ length: Math.max(last - first + 1, 0) }, (_, i) => clean((first + i) * step));
}

/** Below this many decades a log axis also marks 2x and 5x of each decade, so a short range keeps a few ticks. */
const FEW_DECADES = 3;

function logTicks([lo, hi]: Pair): number[] {
  const first = Math.floor(Math.log10(lo) + 1e-9);
  const last = Math.floor(Math.log10(hi) + 1e-9);
  const steps = Math.log10(hi / lo) < FEW_DECADES ? [1, 2, 5] : [1];
  const decades = Array.from(
    { length: Math.max(last - first + 1, 0) },
    (_, i) => 10 ** (first + i),
  );
  return decades
    .flatMap((decade) => steps.map((step) => clean(step * decade)))
    .filter((tick) => tick >= lo * (1 - 1e-9) && tick <= hi * (1 + 1e-9));
}

const TICKERS: Readonly<Record<ScaleKind, (range: Pair, target: number) => number[]>> = {
  linear: linearTicks,
  log: (range) => logTicks(range),
};

/** Tick values inside the range, declared by scale kind. */
export const ticksFor = (kind: ScaleKind, range: Pair, target = 5): number[] =>
  TICKERS[kind](range, target);
