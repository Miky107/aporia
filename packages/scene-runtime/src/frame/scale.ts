import type { Pair } from "../props/read.js";

export type Scale = (value: number) => number;
export type ScaleKind = "linear" | "log";

export const linearScale =
  ([d0, d1]: Pair, [r0, r1]: Pair): Scale =>
  (value) =>
    r0 + ((value - d0) / (d1 - d0)) * (r1 - r0);

export const logScale =
  ([d0, d1]: Pair, [r0, r1]: Pair): Scale =>
  (value) =>
    r0 + ((Math.log10(value) - Math.log10(d0)) / (Math.log10(d1) - Math.log10(d0))) * (r1 - r0);

const SCALES: Readonly<Record<ScaleKind, (domain: Pair, range: Pair) => Scale>> = {
  linear: linearScale,
  log: logScale,
};

/** Log scales need a strictly positive domain; anything else falls back to linear. */
export const effectiveKind = (kind: ScaleKind, [lo]: Pair): ScaleKind => (kind === "log" && lo > 0 ? "log" : "linear");

export const makeScale = (kind: ScaleKind, domain: Pair, range: Pair): Scale =>
  SCALES[effectiveKind(kind, domain)](domain, range);
