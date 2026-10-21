import { receivePatch } from "../moments/momentPatches";
import type { SessionEvent, SessionEventName } from "../session/contracts";
import { joinDelta } from "./joinDelta";
import {
  addFigure,
  addNote,
  markReady,
  markUnavailable,
  newFigure,
  stateTurnOf,
  updateFigure,
  updateTurnFigures,
  updateTutor,
} from "./threadData";
import type { EvidenceMark, Figure, ThreadData, TurnNote } from "./threadTypes";

type EventOf<N extends SessionEventName> = Extract<SessionEvent, { readonly name: N }>;
type Handler<N extends SessionEventName> = (data: ThreadData, event: EventOf<N>) => ThreadData;
/** One handler per asyncapi event. A new event name fails the typecheck until it is handled here. */
type HandlerTable = { readonly [N in SessionEventName]: Handler<N> };

const ignore = (data: ThreadData): ThreadData => data;

function withNote(data: ThreadData, turnId: string, note: TurnNote): ThreadData {
  return updateTutor(data, turnId, (turn) => addNote(turn, note));
}

function evidenceMark(payload: EventOf<"evidence.recorded">["payload"]): EvidenceMark {
  if (payload.outcome === "tension") {
    return "review";
  }
  if (payload.kind === "justify" && payload.outcome === "consistent") {
    return "explained";
  }
  return "practiced";
}

function applyPatch(figure: Figure, patch: EventOf<"moment.patch">["payload"]): Figure {
  const outcome = receivePatch(figure.spec, figure.cursor, patch);
  const ready = patch.final === true && figure.status === "drawing";
  return {
    ...figure,
    spec: outcome.spec,
    cursor: outcome.cursor,
    status: ready ? "ready" : figure.status,
  };
}

/**
 * A patch from a later turn transforms the figure in place; the state it replaces is kept so the
 * card can step back through the figure's history. Patches within the drawing turn just build it.
 */
function patchWithHistory(figure: Figure, patch: EventOf<"moment.patch">): Figure {
  const patched = applyPatch(figure, patch.payload);
  const drawnBy = stateTurnOf(figure);
  if (patch.turnId === drawnBy || patched.spec === figure.spec) {
    return patched;
  }
  const snapshot = { turnId: drawnBy, spec: figure.spec };
  return { ...patched, past: [...(figure.past ?? []), snapshot], stateTurnId: patch.turnId };
}

/** Turns still drawing when their turn ends are settled: aborted turns cannot finish their figure. */
function settleFor(
  reason: EventOf<"turn.completed">["payload"]["reason"],
): (figure: Figure) => Figure {
  const failed = reason === "aborted" || reason === "superseded";
  return (figure) => (failed ? markUnavailable(figure, "tutor") : markReady(figure));
}

const drawingOnly =
  (settle: (figure: Figure) => Figure) =>
  (figure: Figure): Figure =>
    figure.status === "drawing" ? settle(figure) : figure;

export const handlers: HandlerTable = {
  "tutor.delta": (data, event) =>
    updateTutor(data, event.turnId, (turn) => ({
      ...turn,
      text: joinDelta(turn.text, event.payload.text),
    })),
  "tutor.interrupted": (data, event) =>
    updateTutor(data, event.turnId, (turn) => ({
      ...turn,
      text: turn.text.slice(0, event.payload.spokenUntil),
    })),
  "tutor.fallback": (data, event) => {
    const failed = updateTurnFigures(data, event.turnId, (figure) =>
      figure.status === "drawing" ? markUnavailable(figure, "tutor") : figure,
    );
    return withNote(failed, event.turnId, "fallback");
  },
  "turn.completed": (data, event) => {
    // A control change opened no tutor turn, so its completion has nothing to settle or close.
    if (event.payload.evidenceOnly === true) return data;
    const settled = updateTurnFigures(
      data,
      event.turnId,
      drawingOnly(settleFor(event.payload.reason)),
    );
    return updateTutor(settled, event.turnId, (turn) => ({
      ...turn,
      done: true,
      reason: event.payload.reason,
    }));
  },
  "safety.escalated": (data, event) => withNote(data, event.turnId, "safety"),
  "guard.flagged": (data, event) => {
    const { verdict } = event.payload;
    return verdict === "repair" || verdict === "block"
      ? withNote(data, event.turnId, "reviewed")
      : data;
  },
  "moment.created": (data, event) => addFigure(data, newFigure(event.payload, event.turnId)),
  "moment.patch": (data, event) =>
    updateFigure(data, event.payload.momentId, (figure) => patchWithHistory(figure, event)),
  "moment.slow_ready": (data, event) =>
    updateFigure(data, event.payload.momentId, (figure) => ({
      ...figure,
      sandboxRef: event.payload.sandboxRef,
    })),
  "scene.degraded": (data, event) =>
    updateFigure(data, event.payload.momentId, (figure) => markUnavailable(figure, "degraded")),
  "scene.invalid": (data, event) =>
    updateFigure(data, event.payload.momentId, (figure) => markUnavailable(figure, "invalid")),
  "catalog.gap": ignore,
  "annotation.add": ignore,
  "interpretation.made": ignore,
  "thread.mode_changed": (data, event) => ({
    ...data,
    stance: { mode: event.payload.mode, source: event.payload.source },
  }),
  "memory.recalled": (data, event) =>
    updateTutor(data, event.turnId, (turn) => ({ ...turn, memory: event.payload.summary })),
  "review.pending": ignore,
  "evidence.recorded": (data, event) => {
    const { momentId } = event.payload;
    if (momentId === undefined) {
      return data;
    }
    const mark = evidenceMark(event.payload);
    return updateFigure(data, momentId, (figure) => ({ ...figure, evidence: mark }));
  },
  "misconception.detected": ignore,
  "misconception.repaired": ignore,
  "graph.linked": ignore,
  "moment.unpin": (data, event) =>
    updateFigure(data, event.payload.momentId, (figure) => ({ ...figure, pinned: false })),
  "progress.updated": ignore,
  "system.tick": ignore,
  "voice.degraded": ignore,
  "job.completed": ignore,
};
