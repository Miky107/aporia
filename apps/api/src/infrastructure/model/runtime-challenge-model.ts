import {
  challengeInterpretTask,
  challengeNameTask,
  challengeReplyTask,
  challengeWriteTask,
} from "@aporia/tutor";
import type { ChallengeModel } from "../../ports/challenges.js";
import { invoke, type RuntimeNotebookModelDeps } from "./runtime-notebook-model.js";

/** The challenge tasks backed by the guarded model runtime; outputs are parsed against the contract schemas. */
export function createRuntimeChallengeModel(deps: RuntimeNotebookModelDeps): ChallengeModel {
  return {
    nameConcepts: (input) => invoke(deps, challengeNameTask, input),
    writeChallenge: (input) => invoke(deps, challengeWriteTask, input),
    interpretChallenge: (input) => invoke(deps, challengeInterpretTask, input),
    replyToChallenge: (input) => invoke(deps, challengeReplyTask, input),
  };
}
