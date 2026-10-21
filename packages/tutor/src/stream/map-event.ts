import type { Interpretation, SessionEvent, TurnCompletedPayload } from "@aporia/core/generated";
import type { RuntimeEvent, TaskResult } from "@aporia/model-runtime";
import type { SessionEventDraft } from "../domain/types.js";
import type { SafetyCategory } from "../safety/port.js";
import type { StanceMemory } from "../stance/stance.js";

/**
 * The single pure translation from the runtime's event stream (and results) to the session stream. Live turns and
 * replays both go through it, so the same recorded invocations always yield the same events.
 */
export type FieldName =
  | "move"
  | "strategyId"
  | "representation"
  | "fit"
  | "scene"
  | "asks"
  | "say"
  | "mechanism"
  | "reapply";

export type Signal =
  | {
      readonly type: "field";
      readonly name: FieldName;
      readonly value: unknown;
      readonly index?: number;
    }
  | { readonly type: "done"; readonly result: TaskResult<unknown> };

const FIELDS: ReadonlySet<string> = new Set<FieldName>([
  "move",
  "strategyId",
  "representation",
  "fit",
  "scene",
  "asks",
  "say",
  "mechanism",
  "reapply",
]);

/** `/say/2` is element 2 of `say`; `/scene` is the whole field. Deeper or unknown pointers are not tutor fields. */
function fieldOf(
  pointer: string,
): { readonly name: FieldName; readonly index?: number } | undefined {
  const [, name = "", at, ...deeper] = pointer.split("/");
  if (!FIELDS.has(name) || deeper.length > 0) return undefined;
  if (at === undefined) return { name: name as FieldName };
  return /^\d+$/.test(at) ? { name: name as FieldName, index: Number(at) } : undefined;
}

/** Usage, retries and fallbacks stay in the trace (R-06 §4.5): only closed fields and the final result matter here. */
export function signalOf(event: RuntimeEvent<unknown>): Signal | undefined {
  if (event.type === "done") return { type: "done", result: event.result };
  if (event.type !== "partial") return undefined;
  const field = fieldOf(event.pointer);
  return field ? { type: "field", ...field, value: event.value } : undefined;
}

type Name = SessionEvent["event"];

/** `turnId` is part of every payload; the event log adds `schemaVersion`, `seq` and `ts`. */
export function draft(event: Name, turnId: string, data: object): SessionEventDraft {
  return { event, data: { turnId, ...data } } as SessionEventDraft;
}

export const interpretationEvent = (turnId: string, i: Interpretation): SessionEventDraft =>
  draft("interpretation.made", turnId, i);

export const deltaEvent = (turnId: string, text: string, momentRef?: string): SessionEventDraft =>
  draft("tutor.delta", turnId, { text, ...(momentRef ? { momentRef } : {}) });

export type FallbackReason = "provider_down" | "invalid_output" | "budget" | "guard";

export const fallbackEvent = (
  turnId: string,
  reason: FallbackReason,
  strategy: string,
): SessionEventDraft => draft("tutor.fallback", turnId, { reason, strategy });

export const completedEvent = (
  turnId: string,
  data: Omit<TurnCompletedPayload, "schemaVersion" | "seq" | "ts" | "turnId">,
): SessionEventDraft => draft("turn.completed", turnId, data);

/** The stance the turn reads in moved (ADR-035): `previous` is absent for the first reading of a new thread. */
export const modeChangedEvent = (
  turnId: string,
  stance: StanceMemory,
  previous?: StanceMemory["mode"],
): SessionEventDraft =>
  draft("thread.mode_changed", turnId, {
    mode: stance.mode,
    source: stance.source === "person" ? "person" : "inferred",
    ...(previous === undefined ? {} : { previous }),
    ...(stance.confidence === undefined ? {} : { confidence: stance.confidence }),
  });

export const safetyEscalatedEvent = (turnId: string, category: SafetyCategory): SessionEventDraft =>
  draft("safety.escalated", turnId, { category });

/** Runtime failure kinds to the closed `tutor.fallback` reasons. */
export function reasonOf(kind: string): FallbackReason {
  if (kind === "invalid_output") return "invalid_output";
  if (kind === "provider_unavailable" || kind === "no_route") return "provider_down";
  return "budget";
}
