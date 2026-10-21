import type { MomentList } from "@aporia/core/generated";

import { INITIAL_CURSOR } from "../moments/momentPatches";
import { snapshotOf } from "../session/conversation/conversationStore";
import { sceneSpecSchema } from "../session/contracts";
import { addFigure, findTutor, numericParams, sameFigureOf, updateTutor } from "./threadData";
import type { RecoveryDeps } from "./threadRecovery";
import { threadDataOf } from "./threadStore";
import type { Figure, ThreadData } from "./threadTypes";

/** The thread's newest moment with its figure, as GET /threads/{threadId}/moments returns it in `latest`. */
export type LatestFigure = NonNullable<MomentList["latest"]>;

/** Reads the newest moment of a thread; the app passes the moments client, tests pass a fake. */
export type LatestFigureLoader = (threadId: string) => Promise<LatestFigure | null>;

function figureOf(latest: LatestFigure): Figure | null {
  const spec = sceneSpecSchema.safeParse(latest.spec);
  if (!spec.success) {
    return null;
  }
  return {
    momentId: latest.id,
    turnId: latest.turnId,
    figNumber: latest.figNumber,
    title: latest.title,
    spec: spec.data,
    cursor: INITIAL_CURSOR,
    // The moment is its own stored record: it is replayed as it was, never drawn again by a model.
    status: "ready",
    reason: null,
    parentMomentId: null,
    params: numericParams(latest.userParams),
    pinned: latest.pinnedName !== null,
    evidence: null,
  };
}

/**
 * Puts the thread's newest figure back when this device lost it, for example when the page closed before the last
 * save. A figure the device still has is kept as it is, because it may carry later states and this session's
 * control values; that includes the stored copy of a streamed figure under another id (same turn, same figure number). A turn that only the figure brings back is complete: it is history, not a turn in progress.
 */
export function withLatestFigure(data: ThreadData, latest: LatestFigure | null): ThreadData {
  if (latest === null) {
    return data;
  }
  const figure = figureOf(latest);
  if (figure === null || sameFigureOf(data, figure) !== undefined) {
    return data;
  }
  const known = findTutor(data, latest.turnId) !== undefined;
  const next = addFigure(data, figure);
  return known
    ? next
    : updateTutor(next, latest.turnId, (turn) => ({ ...turn, done: true, reason: "done" }));
}

/**
 * After a reload, asks the server for the current thread's newest figure and rebuilds it into the thread when it is
 * missing. Nothing changes when the learner already left that thread or the request fails; the thread stays as saved.
 */
export async function recoverLatestFigure(
  deps: RecoveryDeps,
  load: LatestFigureLoader,
): Promise<void> {
  const threadId = snapshotOf(deps.conversation.getState()).threadId;
  if (threadId === null) {
    return;
  }
  let latest: LatestFigure | null;
  try {
    latest = await load(threadId);
  } catch {
    return;
  }
  if (snapshotOf(deps.conversation.getState()).threadId !== threadId) {
    return;
  }
  const data = threadDataOf(deps.thread.getState());
  const next = withLatestFigure(data, latest);
  if (next !== data) {
    deps.thread.setState(next);
  }
}
