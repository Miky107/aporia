import type { KnId } from "../mastery/types.js";

// An open `holds` edge (t_invalid IS NULL): the learner holds the error until it is repaired.
export interface OpenHold {
  readonly holdId: string;
  readonly misconceptionId: string;
  readonly conceptId: KnId;
  readonly confidence: number;
  readonly openedAt: Date;
  // Distinct representations with a consistent evidence on the concept since the hold opened.
  readonly representations: readonly string[];
}

// Output of interpret.utterance after matching claims against misconception_of(C).
export interface Detection {
  readonly misconceptionId: string;
  readonly conceptId: KnId;
  readonly confidence: number;
}

export interface RepairObservation {
  readonly conceptId: KnId;
  readonly representation: string;
  readonly consistent: boolean;
}
