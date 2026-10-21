export { createTutor, resolveDeps } from "./tutor.js";
export { createSessionDriver } from "./driver/session-driver.js";
export type { GoldenSessionLike, SessionDriverLike } from "./driver/session-driver.js";
export type { TutorDeps } from "./loop/deps.js";
export { scaledTurnLimits } from "./loop/limits.js";
export * from "./domain/types.js";
export * from "./ports/memory.js";
export * from "./ports/memory-context.js";
export { EngineSnapshotSchema, initialSnapshot } from "./discovery/snapshot.js";
export type { EngineSnapshot } from "./discovery/snapshot.js";
export {
  chosenStance,
  DEFAULT_MODE,
  isThreadMode,
  pendingStance,
  StanceMemorySchema,
  THREAD_MODES,
} from "./stance/stance.js";
export type { StanceMemory, StanceSource, ThreadMode } from "./stance/stance.js";
export { createAssembler } from "./context/assembler.js";
export { createOutputGuard } from "./text/output-guard.js";
export {
  isQuestionSentence,
  normalizeTerm,
  ungroundedAsks,
  type Grounding,
} from "./text/grounding.js";
export { catalogCards, catalogExcerpt } from "./tasks/catalog.js";
export {
  notebookSummaryTask,
  retentionInterpretTask,
  retentionQuestionTask,
  retentionReplyTask,
} from "./tasks/notebook-definitions.js";
export {
  challengeInterpretTask,
  challengeNameTask,
  challengeReplyTask,
  challengeWriteTask,
} from "./tasks/challenge-definitions.js";
export { slowGenerateTask } from "./tasks/slow-definitions.js";
export * from "./challenge/index.js";
export { filterMoves, type FilterOutcome } from "./engine/moves.js";
export {
  curriculumCompileTask,
  type CurriculumDraft,
  type CurriculumTaskInput,
} from "./tasks/curriculum-compile.js";
export { materialOutlineTask } from "./tasks/definitions.js";
export { verifyScene, type Verification, type VerifyOptions } from "./scene/verify.js";
