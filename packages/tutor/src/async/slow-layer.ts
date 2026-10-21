import { CHECK_LIMITS, inspectSlowCode, paramSamples } from "@aporia/core";
import type { Moment, SlowCodeInput } from "@aporia/core/generated";
import type { SessionEventDraft, SlowLayerSink, ThreadState } from "../domain/types.js";
import type { Finish } from "../loop/finish.js";
import type { TurnRun } from "../loop/turn-run.js";
import { slowGenerateTask } from "../tasks/slow-definitions.js";
import { detached } from "./detached.js";

const MAX_INTENT = 400;
const MAX_PIECES = 24;
const MAX_PIECE = 60;

interface Gap {
  readonly concept: string;
  readonly wanted: string;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** O(notes) The composer's catalog.gap note, when it wrote one. */
function gapOf(notes: readonly SessionEventDraft[]): Gap | undefined {
  for (const note of notes) {
    if (note.event === "catalog.gap")
      return { concept: note.data.concept, wanted: note.data.wanted };
  }
  return undefined;
}

/** O(params + derived) Declared params at their initial value, then every derived value computed from them. */
function initialParams(model: Moment["spec"]["model"]): Record<string, number> {
  return paramSamples({ ...model, checks: [] }, undefined, CHECK_LIMITS);
}

/** O(primitives + pieces) Labels of the assembly pieces the fast scene draws, else its primitive ids. */
function piecesOf(primitives: Moment["spec"]["primitives"]): string[] {
  const labels = primitives.flatMap((p) =>
    Array.isArray(p["pieces"])
      ? p["pieces"].flatMap((q) =>
          isRecord(q) && typeof q["label"] === "string" ? [q["label"]] : [],
        )
      : [],
  );
  const names = labels.length > 0 ? labels : primitives.map((p) => p.id);
  return names.slice(0, MAX_PIECES).map((n) => n.slice(0, MAX_PIECE));
}

/** O(spec) The task input, written from the fast scene and the gap: nothing in it is the learner's own text. */
export function slowInputOf(moment: Moment, gap: Gap, lang: string): SlowCodeInput {
  const { spec } = moment;
  return {
    lang,
    intent: (gap.wanted.trim() || gap.concept).slice(0, MAX_INTENT),
    representation: spec.model.kind,
    title: moment.title,
    model: spec.model,
    params: initialParams(spec.model),
    pieces: piecesOf(spec.primitives),
  };
}

/**
 * After a turn that drew a new figure the catalog could not fully express, writes its slow layer: runs
 * slow.generate_code, keeps the code only if it passes the static check, stores it and announces `moment.slow_ready`.
 * Any failure ends the job quietly; the fast scene stays and the learner never sees it.
 */
export function slowLayerJob(run: TurnRun, state: ThreadState, finish: Finish): void {
  const sink: SlowLayerSink | undefined = run.deps.slowLayers;
  if (!sink || finish.kind !== "done" || finish.scene?.kind !== "new") return;
  const gap = gapOf(finish.scene.notes);
  if (!gap) return;
  const { moment } = finish.scene;
  const { deps, input } = run;
  deps.scheduler.submit({
    name: `slow:${run.turnId}`,
    run: async (signal) => {
      const assembled = deps.assembler.assemble("slow.generate_code", { state });
      const task = slowInputOf(moment, gap, state.lang);
      const result = await deps.runtime.run(
        slowGenerateTask,
        task,
        detached(run, "slow", assembled, signal),
      );
      if (!result.ok || !inspectSlowCode(result.output.code).ok) return;
      const sandboxRef = deps.newId();
      const { kind, code } = result.output;
      await sink.save({
        sessionId: input.sessionId,
        threadId: input.threadId,
        momentId: moment.id,
        turnId: run.turnId,
        sandboxRef,
        kind,
        code,
        concept: gap.concept,
      });
      // Through the turn's own emit: stamped by the event log and delivered to the live stream like any turn event.
      await run.emit({
        event: "moment.slow_ready",
        data: { momentId: moment.id, sandboxRef, turnId: run.turnId },
      });
    },
  });
}
