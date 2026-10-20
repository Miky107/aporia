// A LeakPart watches one leak channel; the detector composes the relevant parts for the expected answer kind.
export type LeakCode = "direction" | "numeric" | "shape";

export interface LeakPart {
  /** `norm` is the normalized chunk, `raw` the original text. */
  feed(norm: string, raw: string): LeakCode | undefined;
  /** `needsFrameSpace`: the normalized stream did not end with a separator, so the trailing frame space is owed. */
  end(needsFrameSpace: boolean): LeakCode | undefined;
}
