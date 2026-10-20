import type { Constraints } from "./decide.js";

/** Truth reaches the planner only once the learner committed their own prediction (ADR-023 §3). */
export const revealsTruth = (constraints: Constraints): boolean => !constraints.truthHidden;
