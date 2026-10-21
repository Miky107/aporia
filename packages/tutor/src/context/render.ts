import type { Interpretation, PlannerExcerpt, SceneSpec } from "@aporia/core/generated";
import type { Constraints } from "../engine/decide.js";
import type { Truth } from "../engine/probe.js";
import type { CurriculumContext, ThreadState, TurnLine } from "../domain/types.js";

/** What block renderers read; every field is already bounded by its producer. */
export interface ContextSource {
  readonly state: ThreadState;
  readonly constraints?: Constraints | undefined;
  readonly interpretation?: Interpretation | undefined;
  readonly verifier?:
    | { readonly result: "match" | "mismatch" | "unknown"; readonly truth?: Truth | undefined }
    | undefined;
  readonly moment?: MomentView | undefined;
  readonly progression?: PlannerExcerpt | undefined;
  /** Curriculum position of the thread; absent when it has no curriculum, so the block renders nothing. */
  readonly curriculum?: CurriculumContext | undefined;
}

export interface MomentView {
  readonly momentId: string;
  readonly patchSeq: number;
  readonly figNumber: number;
  readonly title: string;
  readonly spec: SceneSpec;
}

/** `limit` is the `:N` of a prompt's context reference (`recent.turns:2`). */
export type Renderer = (src: ContextSource, limit?: number) => string | undefined;

const json = (value: unknown): string => JSON.stringify(value);

export function momentCard(m: MomentView): string {
  const { spec } = m;
  const params = Object.keys(spec.model.params ?? {});
  return json({
    fig: m.figNumber,
    title: m.title,
    kind: spec.model.kind,
    params,
    primitives: spec.primitives.map((p) => `${p.id}:${p.type}`),
    question: spec.question
      ? { text: spec.question.text, expects: spec.question.expects.kind }
      : null,
  });
}

const line = (l: TurnLine): string =>
  `${l.role === "learner" ? "Person" : "Aporia"}: ${l.text}${l.interrupted ? " [interrupted]" : ""}`;

export function recentTurns(lines: readonly TurnLine[]): string | undefined {
  return lines.length === 0 ? undefined : lines.map(line).join("\n");
}

/** Truth enters the context only after the learner committed a prediction: never while it is hidden. */
function verifierText(src: ContextSource): string | undefined {
  const v = src.verifier;
  if (!v) return undefined;
  const reveal = src.constraints?.truthHidden === false && v.truth !== undefined;
  return json(reveal ? { result: v.result, truth: v.truth } : { result: v.result });
}

export const RENDERERS: Readonly<Record<string, Renderer>> = {
  constraints: (s) =>
    s.constraints ? json({ ...s.constraints, autonomy: s.state.learner.autonomy }) : undefined,
  interpretation: (s) =>
    s.interpretation ? json({ ...s.interpretation, utteranceId: undefined }) : undefined,
  "verifier.result": verifierText,
  objective: (s) => s.state.objective,
  "previous.interpretation": (s) =>
    s.state.previousInterpretation
      ? json({ ...s.state.previousInterpretation, utteranceId: undefined })
      : undefined,
  "moment.card": (s) => (s.moment ? momentCard(s.moment) : undefined),
  "moment.spec": (s) => (s.moment ? json(s.moment.spec) : undefined),
  "recent.turns": (s, limit) =>
    recentTurns(limit === undefined ? s.state.recent : s.state.recent.slice(-limit)),
  "thread.summary": (s) => (s.state.summary ? json(s.state.summary) : undefined),
  "learner.excerpt": (s) => `${s.state.learner.level} · ${s.state.learner.excerpt}`,
  "memory.recalled": (s) => s.state.memoryRecalled,
  "curriculum.context": (s) => (s.curriculum ? json(s.curriculum) : undefined),
};
