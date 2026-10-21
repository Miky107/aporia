import type { SessionEvent } from "@aporia/core/generated";
import {
  createMemoryInvocationStore,
  createModelRuntime,
  type Clock,
  type ModelRuntime,
} from "@aporia/model-runtime";
import { createVirtualClock, drive, type VirtualClock } from "@aporia/model-runtime/testing";
import {
  createMemoryContextStore,
  createMemoryEventLog,
  createMemoryGraphReader,
  createMemoryMomentStore,
  createMemoryScheduler,
  createTutor,
  EMPTY_THREAD,
  type MemoryContextStore,
  type MemoryMomentStore,
  type TurnInput,
  type TurnResult,
  type Tutor,
  type TutorDeps,
} from "@aporia/tutor";
import { testRegistry } from "@aporia/tutor/testing";
import { runtimeFromEnv, type Env } from "../executors/runtime/from-env";
import { wallClock } from "../executors/turn/wall-clock";
import type { Persona } from "./persona";
import { createScriptedModel, type ScriptedModel, type TurnCue } from "./scripted-model";

export const SIM_SESSION_ID = "11111111-1111-4111-8111-111111111111";
export const SIM_THREAD_ID = "22222222-2222-4222-8222-222222222222";

/** The learner's autonomy follows their level: novices are guided, experts work independently. */
const AUTONOMY: Readonly<Record<Persona["level"], "guided" | "assisted" | "independent">> = {
  novice: "guided",
  intermediate: "assisted",
  expert: "independent",
};

const UNMETERED = { limitMicroUsd: null, spentMicroUsd: 0, reservedMicroUsd: 0 } as const;

export interface SimTurn {
  readonly result: TurnResult;
  readonly events: readonly SessionEvent[];
}

/** One persona's tutor: its own thread, moments and event log. */
export interface SimHarness {
  readonly tutor: Tutor;
  readonly moments: MemoryMomentStore;
  turn(text: string, index: number): Promise<SimTurn>;
}

/** The model side of a simulation run: scripted (CI) or the profile's real models (local). */
export interface SimEnv {
  open(persona: Persona): SimHarness;
  /** Tells the scripted model what the next turn answers; a no-op for real models. */
  cue(cue: TurnCue): void;
}

interface HarnessParts {
  readonly runtime: ModelRuntime;
  readonly persona: Persona;
  readonly clock: Clock;
  readonly settle: (work: Promise<TurnResult>) => Promise<TurnResult>;
  readonly tenancy?: TutorDeps["tenancy"];
}

function seedThread(context: MemoryContextStore, persona: Persona): void {
  const learner = { autonomy: AUTONOMY[persona.level], level: persona.level, excerpt: "" };
  context.seed({
    ...EMPTY_THREAD(SIM_THREAD_ID),
    mode: persona.mode,
    lang: persona.language,
    learner,
  });
}

/** A tutor over memory ports for one persona. `settle` drives the clock (virtual) or waits (wall clock). */
function createSimHarness({ runtime, persona, clock, settle, tenancy }: HarnessParts): SimHarness {
  let ids = 0;
  const newId = (): string => `00000000-0000-4000-8000-${String(++ids).padStart(12, "0")}`;
  const context = createMemoryContextStore();
  seedThread(context, persona);
  const moments = createMemoryMomentStore();
  const tutor = createTutor({
    runtime,
    events: createMemoryEventLog(() => clock.now()),
    moments,
    graph: createMemoryGraphReader(),
    context,
    scheduler: createMemoryScheduler(),
    clock,
    newId,
    ...(tenancy ? { tenancy } : {}),
  });
  return {
    tutor,
    moments,
    async turn(text, index) {
      const input: TurnInput = {
        sessionId: SIM_SESSION_ID,
        threadId: SIM_THREAD_ID,
        turnId: `turn-${String(index)}`,
        utterance: { clientSeq: index, lang: persona.language, modality: "text", text },
      };
      const events: SessionEvent[] = [];
      const result = await settle(
        tutor.runTurn(
          input,
          { emit: (event) => void events.push(event) },
          new AbortController().signal,
        ),
      );
      return { result, events };
    },
  };
}

/** The scripted profile: deterministic replies on a virtual clock; no network, no keys. */
export function scriptedEnv(): SimEnv {
  const clock: VirtualClock = createVirtualClock();
  const model: ScriptedModel = createScriptedModel({ clock });
  const invocations = createMemoryInvocationStore();
  let ids = 0;
  const runtime = createModelRuntime({
    registry: testRegistry(),
    providers: new Map([[model.provider.id, model.provider]]),
    policy: { stallFailoverMs: 60_000, retryBackoffMs: 250 },
    invocations,
    clock,
    newId: () => `runtime-${String(++ids)}`,
  });
  return {
    open: (persona) =>
      createSimHarness({ runtime, persona, clock, settle: (work) => drive(clock, work) }),
    cue: (cue) => {
      model.cue(cue);
    },
  };
}

/** The local profile: the real tutor over the profile's real models. Needs `APORIA_PROFILE=local`; never run in CI. */
export function localEnv(env: Env): SimEnv {
  const { runtime, privacy } = runtimeFromEnv(env);
  const tenancy = { mode: "cloud", privacy, budget: UNMETERED } as const;
  return {
    open: (persona) =>
      createSimHarness({ runtime, persona, clock: wallClock, settle: (work) => work, tenancy }),
    cue: () => undefined,
  };
}
