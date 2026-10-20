import type { Explanation, Moment } from "@aporia/core/generated";
import type { SessionEventDraft } from "../domain/types.js";
import { patchEvents } from "../scene/patches.js";

type Step = { readonly focus: string; readonly say: string; readonly set?: Record<string, number | string | boolean> | undefined };

/** The explanation as a panel tour: each mechanism step, then the re-application on the last focus (or the first primitive). */
export function tourOf(anchor: Moment, explanation: Pick<Explanation, "mechanism" | "reapply">): Step[] {
  const steps: Step[] = explanation.mechanism.map(({ focus, say, set }) => ({ focus, say, ...(set ? { set } : {}) }));
  const focus = steps.at(-1)?.focus ?? (anchor.spec.primitives[0] as { id?: string } | undefined)?.id;
  const { question, set } = explanation.reapply;
  return focus ? [...steps, { focus, say: question, set }] : steps;
}

/**
 * `explain.mechanism` also leaves its steps on the figure being explained, as a `moment.patch` on that moment (R-07 §3.3).
 * The tour is appended when the figure already has one; the sequence number continues the moment's own patches.
 */
export function mechanismNotes(turnId: string, anchor: Moment | undefined, explanation: Pick<Explanation, "mechanism" | "reapply">): SessionEventDraft[] {
  if (!anchor) return [];
  const tour = tourOf(anchor, explanation);
  if (tour.length === 0) return [];
  const ops = anchor.spec.tour ? tour.map((value) => ({ op: "add", path: "/tour/-", value })) : [{ op: "add", path: "/tour", value: tour }];
  return [{ event: "moment.patch", data: { turnId, momentId: anchor.id, patchSeq: patchEvents(anchor).length + 1, ops, final: true } }];
}
