import type { JsonRecord, JsonValue } from "../domain/json.js";
import type { Moment } from "../domain/moment/moment.js";
import type { MomentPatch } from "../domain/moment/patch.js";
import type { Thread } from "../domain/thread/thread.js";
import type { TutorChunk } from "../domain/tutor/placeholder.js";

// Wire shapes that mirror contracts/schemas. Dates are ISO strings on the wire.

export type ThreadView = {
  readonly id: string;
  readonly title: string;
  readonly mode: string;
  readonly state: string;
  readonly contractId: null;
  readonly rootGoalNodeId: string;
  readonly lastMomentId: string | null;
  readonly experimentArm: null;
  readonly createdAt: string;
};

export type MomentView = {
  readonly id: string;
  readonly threadId: string;
  readonly sessionId: string;
  readonly turnId: string;
  readonly parentMomentId: string | null;
  readonly title: string;
  readonly figNumber: number;
  readonly pinnedName: string | null;
  readonly spec: JsonValue;
  readonly userParams: Readonly<Record<string, number | string | boolean>>;
  readonly activityId: null;
  readonly createdAt: string;
};

export function threadView(thread: Thread): ThreadView {
  return {
    id: thread.id,
    title: thread.title,
    mode: thread.mode,
    state: thread.state,
    contractId: null,
    rootGoalNodeId: `g_${thread.id}`,
    lastMomentId: thread.lastMomentId,
    experimentArm: null,
    createdAt: thread.createdAt.toISOString(),
  };
}

export function momentView(moment: Moment): MomentView {
  return {
    id: moment.id,
    threadId: moment.threadId,
    sessionId: moment.sessionId,
    turnId: moment.turnId,
    parentMomentId: moment.parentMomentId,
    title: moment.title,
    figNumber: moment.figNumber,
    pinnedName: moment.pinnedName,
    spec: moment.spec,
    userParams: moment.userParams,
    activityId: null,
    createdAt: moment.createdAt.toISOString(),
  };
}

export function tutorChunkBody(chunk: TutorChunk): JsonRecord {
  return chunk.momentRef === undefined ? { text: chunk.text } : { text: chunk.text, momentRef: chunk.momentRef };
}

export function momentPatchBody(patch: MomentPatch): JsonRecord {
  return { momentId: patch.momentId, patchSeq: patch.patchSeq, ops: patch.ops, final: patch.final };
}
