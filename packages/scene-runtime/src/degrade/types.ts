/** Rung of the ADR-028 ladder that produced the figure: none (as authored), a degraded primitive, a table of the model, or text only. */
export type Rung = "none" | "primitive" | "table" | "text";

export interface Degradation {
  readonly rung: Rung;
  /** Why the previous rung failed; empty for `none`. */
  readonly reasons: readonly string[];
  /** Primitives replaced by their `degradesTo` target, as `id: from -> to`. */
  readonly replaced: readonly string[];
}

export const NONE: Degradation = { rung: "none", reasons: [], replaced: [] };

export const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));
