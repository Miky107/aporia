import {
  SCENE_POLICY,
  type Moment,
  type SceneRequest,
  type SceneSpec,
} from "@aporia/core/generated";
import type { ContextSource } from "../context/render.js";
import type { SessionEventDraft } from "../domain/types.js";
import type { TurnRun } from "../loop/turn-run.js";
import { draft } from "../stream/map-event.js";
import { composeTask } from "../tasks/registry.js";
import type { ComposeTaskInput } from "../tasks/definitions.js";
import type { SceneOutcome } from "./types.js";
import { salvageSpec } from "./salvage.js";
import { fastPathFor, type FastPathPolicy } from "./template.js";
import { degradeSpec, verifyScene, type Rung, type VerifyOptions } from "./verify.js";

export interface ComposeInput {
  readonly request: SceneRequest;
  /** The moment being looked at: the previous moment kept when composition fails, and the parent of a patch. */
  readonly anchor?: Moment | undefined;
  readonly src: ContextSource;
  /** The fast-path policy; defaults to `scene.fastPath` in contracts/policies.yaml. */
  readonly fastPath?: FastPathPolicy | undefined;
}

interface Draft {
  readonly spec: SceneSpec;
  readonly title: string;
}

/** The last draft that failed verification, the paths of its failures and whether they were all soft. */
interface Failed {
  readonly found: Draft;
  readonly paths: readonly string[];
  readonly soft: boolean;
}

/** The draft that failed verification, with the verifier's errors for it. */
interface Repair {
  readonly draft: Draft;
  readonly errors: readonly string[];
}

const WORST_ACCEPTED_FIRST: Rung = "primitive";
const WORST_ACCEPTED_DEGRADED: Rung = "table";

class Composition {
  readonly notes: SessionEventDraft[] = [];
  readonly momentId: string;
  private readonly grounding: Pick<VerifyOptions, "sources" | "facts">;
  /** What the learner asked the figure to show, for the thin-figure check of a drafted scene. */
  private readonly asked: Pick<VerifyOptions, "intent" | "lang">;

  constructor(
    private readonly run: TurnRun,
    private readonly input: ComposeInput,
  ) {
    this.momentId = run.deps.newId();
    this.grounding = { sources: input.request.spans, facts: input.request.facts };
    this.asked = { intent: input.request.intent, lang: run.input.utterance.lang };
  }

  private note(event: string, data: object): void {
    this.notes.push(draft(event as never, this.run.turnId, data));
  }

  private async accept(found: Draft, degraded: boolean): Promise<SceneOutcome> {
    const { run, input } = this;
    const moment: Moment = {
      id: this.momentId,
      sessionId: run.input.sessionId,
      threadId: run.input.threadId,
      turnId: run.turnId,
      createdAt: new Date(run.deps.clock.now()).toISOString(),
      figNumber: await run.deps.moments.nextFigNumber(run.input.threadId),
      title: found.title,
      spec: found.spec,
      userParams: {},
      ...(input.request.action === "patch_anchor" && input.anchor
        ? { parentMomentId: input.anchor.id }
        : {}),
    };
    if (degraded)
      this.note("scene.degraded", {
        fallback: "degraded_scene",
        momentId: moment.id,
        reason: "verification",
      });
    return { kind: "new", moment, degraded, notes: this.notes };
  }

  /** Previous moment kept when there is one, a text-only turn otherwise (R-07 §5 ladder, last two rungs before the Socratic text). */
  private fallback(reason: string): SceneOutcome {
    const { anchor } = this.input;
    this.note("scene.degraded", {
      fallback: anchor ? "previous_moment" : "text_turn",
      momentId: anchor?.id ?? this.momentId,
      reason,
    });
    return { kind: anchor ? "kept" : "none", notes: this.notes };
  }

  private reasonFor(kind: string): string {
    return this.run.abortKind === "soft" ? "deadline" : kind;
  }

  /** Task input for one attempt; a repair attempt carries the draft it repairs and the errors flagged in it. */
  private taskInput(repair: Repair | undefined): ComposeTaskInput {
    const { run, input } = this;
    return {
      ...input.request,
      lang: run.input.utterance.lang,
      ...(repair ? { previousDraft: repair.draft, repairErrors: [...repair.errors] } : {}),
    };
  }

  /** A template the plan names skips the model call; a rejected one is noted and the compose call runs instead. */
  private fastPath(): Draft | undefined {
    const { run, input } = this;
    const policy = input.fastPath ?? SCENE_POLICY.fastPath;
    const outcome = fastPathFor(
      input.request,
      { maxRung: WORST_ACCEPTED_FIRST, ...this.grounding },
      () => run.deps.clock.now(),
      policy,
    );
    if (outcome.kind === "expanded") return { spec: outcome.spec, title: outcome.title };
    if (outcome.kind === "rejected")
      this.note("scene.invalid", {
        errors: outcome.errors,
        momentId: this.momentId,
        source: "template",
      });
    return undefined;
  }

  async execute(): Promise<SceneOutcome> {
    const { run, input } = this;
    const templated = this.fastPath();
    if (templated) return this.accept(templated, false);
    const assembled = run.deps.assembler.assemble("compose.scene", input.src);
    let repair: Repair | undefined;
    let last: Failed | undefined;
    for (let attempt = 0; attempt <= run.deps.limits.maxRepairsPerTask; attempt += 1) {
      const out = await run.call(composeTask, this.taskInput(repair), assembled);
      if (!out.ok) return this.fallback(this.reasonFor(out.kind));
      const found = { spec: salvageSpec(out.output.spec), title: out.output.title };
      if (out.output.gap) this.note("catalog.gap", out.output.gap);
      const checked = verifyScene(found.spec, {
        maxRung: WORST_ACCEPTED_FIRST,
        ...this.grounding,
        ...this.asked,
      });
      if (checked.ok) return this.accept(found, false);
      this.note("scene.invalid", { errors: checked.errors, momentId: this.momentId });
      repair = { draft: found, errors: checked.errors };
      last = { found, paths: checked.paths, soft: checked.soft };
    }
    return this.degrade(last);
  }

  private async degrade(last: Failed | undefined): Promise<SceneOutcome> {
    // A sound figure that stayed thin through every repair still beats no figure: it shows what it can.
    if (last?.soft) return this.accept(last.found, false);
    const spec = last ? degradeSpec(last.found.spec, last.paths) : undefined;
    const checked = spec
      ? verifyScene(spec, { maxRung: WORST_ACCEPTED_DEGRADED, ...this.grounding })
      : undefined;
    if (last && spec && checked?.ok) return this.accept({ spec, title: last.found.title }, true);
    return this.fallback("invalid_output");
  }
}

/** compose.scene with the self-repair loop: draft, verify, one repair with the verifier's errors, degrade, keep the previous moment. */
export function composeScene(run: TurnRun, input: ComposeInput): Promise<SceneOutcome> {
  return new Composition(run, input).execute();
}
