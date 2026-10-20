import type { Moment, SessionEvent } from "@aporia/core/generated";
import {
  createMemoryInvocationStore,
  createModelRuntime,
  type InvocationStore,
  type ModelRequest,
  type ModelRuntime,
} from "@aporia/model-runtime";
import {
  createScriptedProvider,
  createVirtualClock,
  drive,
  errorOf,
  failAttempt,
  jsonAttempt,
  usage,
  type AttemptScript,
  type ScriptedProvider,
  type VirtualClock,
} from "@aporia/model-runtime/testing";
import { DEFAULT_LANG } from "../domain/lang.js";
import type { ContextStore, ThreadState, TurnInput, TurnResult, Tutor } from "../domain/types.js";
import type { TutorDeps } from "../loop/deps.js";
import { createMemoryContextStore, EMPTY_THREAD } from "../ports/memory-context.js";
import {
  createMemoryEventLog,
  createMemoryGraphReader,
  createMemoryMomentStore,
  createMemoryScheduler,
  type MemoryEventLog,
  type MemoryMomentStore,
  type MemoryScheduler,
} from "../ports/memory.js";
import { createTutor } from "../tutor.js";
import { testRegistry } from "./catalog.js";

export type TaskKey = "interpret_utterance" | "plan_turn" | "compose_scene" | "explain_mechanism" | "summarize_thread" | "assess_justification";

/** A scripted reply: a JSON value, or a full provider script for delays, hangs and errors. */
export type Reply = { readonly json: unknown; readonly delayMs?: number; readonly gapMs?: number } | AttemptScript;
export type Scripts = Partial<Record<TaskKey, readonly Reply[]>>;

export const SESSION_ID = "11111111-1111-4111-8111-111111111111";
export const THREAD_ID = "22222222-2222-4222-8222-222222222222";

const isScript = (reply: Reply): reply is AttemptScript => Array.isArray(reply);
const FRAGMENT = 64;

/** The JSON arrives in fragments `gapMs` apart, so a reply takes real (virtual) time to finish streaming. */
function gapped(json: unknown, gapMs: number): AttemptScript {
  const steps = jsonAttempt(JSON.stringify(json), FRAGMENT, usage(120, 60));
  return steps.flatMap((step): AttemptScript => (step.type === "json-delta" ? [{ type: "delay", ms: gapMs }, step] : [step]));
}

function scriptOf(reply: Reply): AttemptScript {
  if (isScript(reply)) return reply;
  if (reply.gapMs !== undefined) return gapped(reply.json, reply.gapMs);
  const attempt = jsonAttempt(JSON.stringify(reply.json), FRAGMENT, usage(120, 60));
  return reply.delayMs === undefined ? attempt : [{ type: "delay", ms: reply.delayMs }, ...attempt];
}

const taskOf = (req: ModelRequest): string => (req.output.kind === "json" ? req.output.name.replace(/^emit_/, "") : "text");

export const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export interface HarnessOptions {
  readonly scripts?: Scripts;
  readonly state?: Partial<ThreadState>;
  /** Language tag of the learner's utterances; English when absent. */
  readonly lang?: string;
  readonly anchor?: Moment;
  readonly limits?: TutorDeps["limits"];
  readonly aiMode?: TutorDeps["aiMode"];
  readonly invocations?: InvocationStore;
  readonly guard?: TutorDeps["guard"];
  readonly assessments?: TutorDeps["assessments"];
}

export interface TurnOutcome {
  readonly result: TurnResult;
  readonly events: readonly SessionEvent[];
}

export interface Harness {
  readonly clock: VirtualClock;
  readonly provider: ScriptedProvider;
  readonly runtime: ModelRuntime;
  readonly events: MemoryEventLog;
  readonly moments: MemoryMomentStore;
  readonly context: ContextStore;
  readonly scheduler: MemoryScheduler;
  readonly invocations: InvocationStore;
  readonly tutor: Tutor;
  /** Runs one turn on the virtual clock; `signal` lets a test barge in. */
  turn(text: string, over?: Partial<TurnInput>, signal?: AbortSignal): Promise<TurnOutcome>;
  /** Task names the provider saw, in order. */
  readonly tasks: () => readonly string[];
}

function scriptedProvider(clock: ReturnType<typeof createVirtualClock>, scripts: Scripts | undefined): ReturnType<typeof createScriptedProvider> {
  const seen = new Map<string, number>();
  return createScriptedProvider({
    id: "p",
    clock,
    script: (_call, req) => {
      const task = taskOf(req);
      const n = seen.get(task) ?? 0;
      seen.set(task, n + 1);
      const reply = scripts?.[task as TaskKey]?.[n];
      return reply === undefined ? failAttempt(errorOf("server")) : scriptOf(reply);
    },
  });
}

function runtimeOf(provider: ReturnType<typeof createScriptedProvider>, parts: Omit<Parameters<typeof createModelRuntime>[0], "registry" | "providers" | "policy">): ReturnType<typeof createModelRuntime> {
  return createModelRuntime({
    registry: testRegistry(),
    providers: new Map([[provider.id, provider]]),
    policy: { stallFailoverMs: 60_000, retryBackoffMs: 250 },
    ...parts,
  });
}

/** Everything a tutor test needs: scripted provider routed by task, virtual clock, memory ports, uuid ids. */
export function createHarness(o: HarnessOptions = {}): Harness {
  const clock = createVirtualClock();
  const provider = scriptedProvider(clock, o.scripts);
  const invocations = o.invocations ?? createMemoryInvocationStore();
  let ids = 100;
  const newId = (): string => uuid(ids++);
  const runtime = runtimeOf(provider, { invocations, clock, newId });
  const events = createMemoryEventLog(() => clock.now());
  const moments = createMemoryMomentStore();
  const context = createMemoryContextStore();
  const scheduler = createMemoryScheduler();
  context.seed({ ...EMPTY_THREAD(THREAD_ID), ...o.state });
  if (o.anchor) void moments.put(o.anchor);
  const tutor = createTutor({
    runtime,
    events,
    moments,
    graph: createMemoryGraphReader(),
    context,
    scheduler,
    clock,
    newId,
    ...(o.limits ? { limits: o.limits } : {}),
    ...(o.aiMode ? { aiMode: o.aiMode } : {}),
    ...(o.guard ? { guard: o.guard } : {}),
    ...(o.assessments ? { assessments: o.assessments } : {}),
  });
  let turns = 0;
  return {
    clock,
    provider,
    runtime,
    events,
    moments,
    context,
    scheduler,
    invocations,
    tutor,
    tasks: () => provider.requests.map(taskOf),
    async turn(text, over = {}, signal = new AbortController().signal) {
      const n = turns++;
      const input: TurnInput = {
        sessionId: SESSION_ID,
        threadId: THREAD_ID,
        turnId: `turn-${String(n)}`,
        utterance: { clientSeq: n, lang: o.lang ?? DEFAULT_LANG, modality: "text", text },
        ...(o.anchor ? { anchorMomentId: o.anchor.id } : {}),
        ...over,
      };
      const emitted: SessionEvent[] = [];
      const result = await drive(clock, tutor.runTurn(input, { emit: (e) => void emitted.push(e) }, signal));
      return { result, events: emitted };
    },
  };
}

export { createVirtualClock, drive };
