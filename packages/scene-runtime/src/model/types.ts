import type { Pair } from "../props/read.js";

export type Params = Readonly<Record<string, number>>;
export type Fn = (x: number) => number;
export interface Sample {
  readonly x: number;
  readonly y: number;
}
export interface TableData {
  readonly columns: readonly { readonly key: string; readonly label: string }[];
  readonly rows: readonly Readonly<Record<string, number>>[];
}

/** The truth model reduced to what primitives read: a function and/or a dataset. */
export interface SceneModel {
  readonly kind: string;
  readonly expr: string | undefined;
  readonly domain: Pair | undefined;
  /** Missing for non-function models; returns NaN where the expression is undefined. */
  readonly fn: Fn | undefined;
  /** `n` samples across `domain`, memoized per (domain, n). */
  sample(domain: Pair, n: number): readonly Sample[];
  /** Sampled model as table rows (the ADR-028 degradation target). */
  table(): TableData;
}
