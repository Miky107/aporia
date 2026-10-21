import type { Moment, PlannerExcerpt } from "@aporia/core/generated";
import type { ContextSource, MomentView } from "../context/render.js";
import type { CurriculumContext, ThreadState, TurnInput } from "../domain/types.js";
import type { FigureRef } from "../text/fig-markers.js";
import type { ResolvedDeps } from "./deps.js";
import type { TurnRun } from "./turn-run.js";

/** What a turn knows before any model call: the bounded thread projection, the focused moment, the graph excerpt and the curriculum position. */
export interface Frame {
  readonly state: ThreadState;
  readonly anchor: Moment | undefined;
  readonly excerpt: PlannerExcerpt;
  readonly curriculum: CurriculumContext | null;
}

export async function loadFrame(run: TurnRun): Promise<Frame> {
  const { input, deps } = run;
  const [state, excerpt, curriculum] = await Promise.all([
    deps.context.load(input.threadId),
    deps.graph.excerpt(input.threadId),
    loadCurriculum(deps, input),
  ]);
  const anchorId = input.anchorMomentId ?? state.activeMomentId;
  const anchor = anchorId === undefined ? undefined : await deps.moments.get(anchorId);
  return { state, anchor, excerpt, curriculum };
}

/**
 * Additive: without a reader or an owner nothing is read. A failed read leaves the turn without curriculum context
 * rather than failing it, since the block is optional for the prompt.
 */
async function loadCurriculum(
  deps: ResolvedDeps,
  input: TurnInput,
): Promise<CurriculumContext | null> {
  if (deps.curriculum === undefined || input.ownerId === undefined) return null;
  return deps.curriculum.read(input.ownerId, input.threadId).catch((): null => null);
}

export const viewOf = (m: Moment): MomentView => ({
  momentId: m.id,
  patchSeq: 0,
  figNumber: m.figNumber ?? 1,
  title: m.title,
  spec: m.spec,
});

export const figureOf = (m: Moment | undefined): FigureRef | undefined =>
  m?.figNumber === undefined ? undefined : { figNumber: m.figNumber, momentId: m.id };

export function sourceOf(frame: Frame, extra: Partial<ContextSource> = {}): ContextSource {
  return {
    state: frame.state,
    moment: frame.anchor ? viewOf(frame.anchor) : undefined,
    progression: frame.excerpt,
    curriculum: frame.curriculum ?? undefined,
    ...extra,
  };
}
