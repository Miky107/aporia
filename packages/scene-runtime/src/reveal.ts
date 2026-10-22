import type { Props } from "./props/read.js";

/** Stages a gate waits for; `never` means the primitive is not gated. */
const GATES: ReadonlySet<string> = new Set(["prediction", "answer"]);

/** True when `revealAfter` names a stage that gates the primitive. O(1). */
export const isGated = (stage: unknown): boolean => typeof stage === "string" && GATES.has(stage);

/** True when `revealAfter` names a stage that has not passed yet (an answer implies the prediction). O(1). */
export function isWithheld(props: Props, revealed: ReadonlySet<string>): boolean {
  const stage = props["revealAfter"];
  if (typeof stage !== "string" || !GATES.has(stage)) return false;
  return !(revealed.has(stage) || (stage === "prediction" && revealed.has("answer")));
}

/** True once the person has predicted (the prediction or the answer stage has passed). O(1). */
export const isPredicted = (revealed: ReadonlySet<string>): boolean =>
  revealed.has("prediction") || revealed.has("answer");

/** True while derived values must stay hidden: masking is asked for and the person has not predicted yet. O(1). */
export const isMasking = (maskDerived: boolean, revealed: ReadonlySet<string>): boolean =>
  maskDerived && !isPredicted(revealed);

/** True once the answer stage has passed: items marked `reveal: true` show from then on. O(1). */
export const isAnswered = (revealed: ReadonlySet<string>): boolean => revealed.has("answer");
