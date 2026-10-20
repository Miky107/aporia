import type { ContextEvent, ThreadState, TurnResult } from "../domain/types.js";
import { schedulePostTurn } from "../async/post-turn.js";
import { createdEvent, patchEvents } from "../scene/patches.js";
import { completedEvent, deltaEvent, fallbackEvent } from "../stream/map-event.js";
import type { SceneOutcome } from "../scene/types.js";
import type { Finish } from "./finish.js";
import type { Frame } from "./frame.js";
import type { TurnRun } from "./turn-run.js";

const STRATEGY = "socratic_text_turn";

async function interrupted(run: TurnRun, cause: "hard" | "superseded"): Promise<TurnResult> {
  if (run.deltas > 0) await run.emit({ event: "tutor.interrupted", data: { turnId: run.turnId, spokenUntil: run.spokenChars } });
  await run.emit(completedEvent(run.turnId, { awaiting: "learner", degraded: true, reason: cause === "superseded" ? "superseded" : "aborted" }));
  return { status: cause === "superseded" ? "superseded" : "aborted", calls: run.budget.calls };
}

interface Told {
  readonly tutorText: string;
  readonly momentId: string | undefined;
  readonly pending?: boolean;
}

type TurnFacts = Pick<Extract<ContextEvent, { kind: "turn" }>, "hasResponse" | "ladderRung" | "stuckCounter" | "clarified">;

function factsOf(frame: Frame, finish: Finish): TurnFacts {
  const { state } = frame;
  const facts = finish.facts;
  return {
    hasResponse: facts?.hasResponse ?? state.hasResponse,
    ladderRung: facts?.ladderRung ?? state.ladderRung,
    stuckCounter: facts?.stuckCounter ?? state.stuckCounter,
    clarified: facts?.clarified ?? false,
  };
}

function turnEvent(run: TurnRun, frame: Frame, finish: Finish, told: Told & { readonly pending: boolean }): ContextEvent {
  const done = finish.kind === "done" ? finish : undefined;
  return {
    kind: "turn",
    turnId: run.turnId,
    learnerText: run.input.utterance.text ?? "",
    lang: run.input.utterance.lang,
    tutorText: told.tutorText,
    move: done?.move ?? "none",
    interpretation: finish.interpretation,
    activeMomentId: told.momentId,
    pendingQuestion: told.pending,
    epistemicType: done?.epistemicType,
    ...factsOf(frame, finish),
  };
}

/** Notes, then the verified core of the moment and its sections as patches; the moment is stored once it is announced. */
async function emitScene(run: TurnRun, finish: Extract<Finish, { kind: "done" }>): Promise<string | undefined> {
  const scene = finish.scene;
  if (!scene) return undefined;
  for (const note of scene.notes) await run.emit(note);
  if (scene.kind !== "new") return undefined;
  await run.deps.moments.put(scene.moment);
  await run.emit(createdEvent(scene.moment));
  for (const patch of patchEvents(scene.moment)) await run.emit(patch);
  return scene.moment.id;
}

async function close(run: TurnRun, frame: Frame, finish: Finish, told: Told): Promise<ThreadState> {
  const created = finish.kind === "done" && finish.scene?.kind === "new" ? finish.scene.moment : undefined;
  const facts = finish.facts;
  const answered = finish.interpretation?.intent === "prediction";
  const pending = created ? created.spec.question != null : (facts?.pending ?? frame.state.pendingQuestion) && !answered;
  return run.deps.context.record(run.input.threadId, turnEvent(run, frame, finish, { ...told, pending }));
}

async function textTurn(run: TurnRun, frame: Frame, finish: Extract<Finish, { kind: "fallback" }>): Promise<TurnResult> {
  const reason = finish.reason === "aborted" ? "budget" : finish.reason;
  let text = run.spoken.join(" ");
  if (run.deltas === 0) {
    const span = finish.interpretation?.prediction?.span;
    text = run.deps.texts.socratic(run.input.utterance.lang, span);
    await run.emit(fallbackEvent(run.turnId, reason, STRATEGY));
    run.spoken.push(text);
    run.deltas += 1;
    await run.emit(deltaEvent(run.turnId, text));
  }
  const next = await close(run, frame, finish, { tutorText: text, momentId: undefined });
  await run.emit(completedEvent(run.turnId, { awaiting: "learner", degraded: true, reason: "fallback" }));
  schedulePostTurn(run, next, finish);
  return { status: "fallback", move: "none", momentId: null, calls: run.budget.calls, degraded: true };
}

const degradedScene = (scene: SceneOutcome | undefined): boolean => scene?.kind === "none" || scene?.kind === "kept" || (scene?.kind === "new" && scene.degraded);

async function complete(run: TurnRun, frame: Frame, finish: Extract<Finish, { kind: "done" }>): Promise<TurnResult> {
  const momentId = await emitScene(run, finish);
  for (const note of finish.notes ?? []) await run.emit(note);
  const next = await close(run, frame, finish, { tutorText: finish.text, momentId });
  const degraded = run.degraded || degradedScene(finish.scene);
  await run.emit(completedEvent(run.turnId, { awaiting: "learner", degraded, move: finish.move, reason: "done" }));
  schedulePostTurn(run, next, finish);
  return { status: "done", move: finish.move, momentId: momentId ?? null, calls: run.budget.calls, degraded };
}

/** The single exit of a turn: picks the closing events from how the stages ended and what cut the turn short. */
export function settle(run: TurnRun, frame: Frame | undefined, finish: Finish): Promise<TurnResult> {
  const cause = run.abortKind;
  if (cause === "superseded" || (cause === "hard" && finish.kind !== "done")) return interrupted(run, cause);
  if (!frame) return interrupted(run, "hard");
  return finish.kind === "fallback" ? textTurn(run, frame, finish) : complete(run, frame, finish);
}
