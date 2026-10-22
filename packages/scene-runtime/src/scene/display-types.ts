/** Why a figure must not be shown. Every code is a reason the composer can be told about and a metric label. */
export type DisplayProblemCode =
  | "invalid_spec"
  | "degraded"
  | "unbound_param"
  | "unbound_readout"
  | "raw_id_label"
  | "text_outside"
  | "text_overlap"
  | "text_over_line"
  | "flat_series"
  | "view_overlap"
  | "table_cut"
  | "dead_control";

export interface DisplayProblem {
  readonly code: DisplayProblemCode;
  /** One sentence naming what is wrong and where, written to be fed back to the composer as a repair error. */
  readonly message: string;
}
