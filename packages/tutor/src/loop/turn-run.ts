import type {
  AssembledContext,
  RunContext,
  TaskDefinition,
  TaskResult,
} from "@aporia/model-runtime";
import type { EngineSnapshot } from "../discovery/snapshot.js";
import type { SessionEventDraft, TurnInput, TutorSink } from "../domain/types.js";
import { reasonOf, signalOf, type FallbackReason, type FieldName } from "../stream/map-event.js";
import { CallBudget } from "./call-budget.js";
import type { ResolvedDeps } from "./deps.js";

export type AbortKind = "none" | "soft" | "hard" | "superseded";

export type CallOutcome<O> =
  | { readonly ok: true; readonly output: O }
  | { readonly ok: false; readonly kind: "aborted" | "limit" | FallbackReason };

/** `index` is the array position of a closed element (`/say/2` is `say`, 2); absent for a closed object field. */
export type FieldHandler = (name: FieldName, value: unknown, index?: number) => Promise<void>;

const outcomeOf = <O>(result: TaskResult<O> | undefined): CallOutcome<O> => {
  if (!result) return { ok: false, kind: "provider_down" };
  if (result.ok) return { ok: true, output: result.output };
  return result.error.kind === "aborted"
    ? { ok: false, kind: "aborted" }
    : { ok: false, kind: reasonOf(result.error.kind) };
};

/**
 * Mutable state of one turn: the single abort signal, the call budget, the ordered event emission and what was spoken.
 * Stages receive it instead of long parameter lists.
 */
export class TurnRun {
  readonly controller = new AbortController();
  readonly budget: CallBudget;
  abortKind: AbortKind = "none";
  /** Discovery Engine position after this turn's decision step; settle persists it. */
  engine: EngineSnapshot | undefined = undefined;
  /** Actual cost of this turn's model calls so far. Cache hits and replays cost nothing here. */
  private spentMicroUsd = 0;
  deltas = 0;
  degraded = false;
  /** Set when the soft deadline cut a streaming call after some text was already spoken. */
  softCut = false;
  private streaming: AbortController | undefined;
  readonly spoken: string[] = [];
  private chain: Promise<void> = Promise.resolve();

  constructor(
    readonly deps: ResolvedDeps,
    readonly input: TurnInput,
    private readonly sink: TutorSink,
  ) {
    this.budget = new CallBudget(deps.limits.maxModelCalls);
  }

  get turnId(): string {
    return this.input.turnId;
  }

  get spokenChars(): number {
    return this.spoken.join(" ").length;
  }

  /** Events are stamped and delivered strictly in call order, even when stages run concurrently. */
  emit(event: SessionEventDraft): Promise<void> {
    const next = this.chain.then(async () => {
      await this.sink.emit(await this.deps.events.append(this.input.sessionId, event));
    });
    this.chain = next.catch(() => undefined);
    return next;
  }

  abort(kind: Exclude<AbortKind, "none">): void {
    if (this.abortKind !== "none") return;
    this.abortKind = kind;
    this.controller.abort();
  }

  /** Soft deadline with speech already out: only the streaming call stops, the turn itself goes on to its closing. */
  cutStream(): void {
    this.softCut = true;
    this.streaming?.abort();
  }

  /** Re-arms speech after a cut, for the closing the turn writes. */
  resume(): void {
    this.softCut = false;
  }

  /** A signal that follows the turn's own but can also be cut on its own. */
  private scoped(): AbortController {
    const call = new AbortController();
    const stop = (): void => {
      call.abort();
    };
    if (this.controller.signal.aborted) stop();
    else this.controller.signal.addEventListener("abort", stop, { once: true });
    return call;
  }

  runContext(
    assembled: AssembledContext,
    signal: AbortSignal = this.controller.signal,
  ): RunContext {
    return {
      sessionId: this.input.sessionId,
      turnId: this.input.turnId,
      assembled,
      signal,
      tenancy: this.deps.tenancy,
      aiMode: this.deps.aiMode,
    };
  }

  async call<I, O>(
    task: TaskDefinition<I, O>,
    input: I,
    assembled: AssembledContext,
  ): Promise<CallOutcome<O>> {
    if (this.controller.signal.aborted) return { ok: false, kind: "aborted" };
    if (!this.admit()) return { ok: false, kind: "limit" };
    const result = await this.deps.runtime.run(task, input, this.runContext(assembled));
    this.account(result);
    return outcomeOf(result);
  }

  /** A call starts only while the turn is under its USD cap and has call budget left. */
  private admit(): boolean {
    return this.spentMicroUsd < this.deps.limits.maxTurnMicroUsd && this.budget.take();
  }

  private account(result: TaskResult<unknown> | undefined): void {
    if (result !== undefined && !result.invocation.cached)
      this.spentMicroUsd += result.invocation.costMicroUsd;
  }

  /** Like `call`, but hands each closed field to `onField` as soon as it arrives (so `say` can start before the call ends). */
  async callStreaming<I, O>(
    task: TaskDefinition<I, O>,
    input: I,
    assembled: AssembledContext,
    onField: FieldHandler,
  ): Promise<CallOutcome<O>> {
    if (this.controller.signal.aborted) return { ok: false, kind: "aborted" };
    if (!this.admit()) return { ok: false, kind: "limit" };
    const call = this.scoped();
    this.streaming = call;
    let result: TaskResult<O> | undefined;
    for await (const event of this.deps.runtime.stream(
      task,
      input,
      this.runContext(assembled, call.signal),
    )) {
      const signal = signalOf(event);
      if (signal?.type === "field") await onField(signal.name, signal.value, signal.index);
      if (signal?.type === "done") result = signal.result as TaskResult<O>;
    }
    this.streaming = undefined;
    this.account(result);
    return outcomeOf(result);
  }
}
