import type { Moment, PlannerExcerpt } from "@aporia/core/generated";
import type { ContextSource, MomentView } from "../context/render.js";
import type { ThreadState } from "../domain/types.js";
import type { FigureRef } from "../text/fig-markers.js";
import type { TurnRun } from "./turn-run.js";

/** What a turn knows before any model call: the bounded thread projection, the focused moment and the graph excerpt. */
export interface Frame {
  readonly state: ThreadState;
  readonly anchor: Moment | undefined;
  readonly excerpt: PlannerExcerpt;
}

export async function loadFrame(run: TurnRun): Promise<Frame> {
  const { input, deps } = run;
  const [state, excerpt] = await Promise.all([deps.context.load(input.threadId), deps.graph.excerpt(input.threadId)]);
  const anchorId = input.anchorMomentId ?? state.activeMomentId;
  const anchor = anchorId === undefined ? undefined : await deps.moments.get(anchorId);
  return { state, anchor, excerpt };
}

export const viewOf = (m: Moment): MomentView => ({ momentId: m.id, patchSeq: 0, figNumber: m.figNumber ?? 1, title: m.title, spec: m.spec });

export const figureOf = (m: Moment | undefined): FigureRef | undefined => (m?.figNumber === undefined ? undefined : { figNumber: m.figNumber, momentId: m.id });

export function sourceOf(frame: Frame, extra: Partial<ContextSource> = {}): ContextSource {
  return { state: frame.state, moment: frame.anchor ? viewOf(frame.anchor) : undefined, progression: frame.excerpt, ...extra };
}
