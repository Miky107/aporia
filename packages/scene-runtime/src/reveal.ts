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
