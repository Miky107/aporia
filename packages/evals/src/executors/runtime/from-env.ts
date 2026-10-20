import { createModelRuntime, type ModelRuntime } from "@aporia/model-runtime";
import { createAiSdkProviders } from "@aporia/model-runtime/aisdk";
import { profileFromEnv, setupProfile, type ProfileSetup } from "./profile";

export type Env = Readonly<Record<string, string | undefined>>;

export interface EnvRuntime {
  readonly runtime: ModelRuntime;
  readonly profile: string;
  readonly privacy: ProfileSetup["privacy"];
  /** The selected profile's latency scale (1 when unset); stretches the tutor's wall-clock turn limits. */
  readonly timeoutScale: number;
}

/** Reads secret refs (`env:NAME` or bare `NAME`) from the process environment. */
const envSecrets = (env: Env): { get(ref: string): Promise<string | undefined> } => ({
  get: (ref) => Promise.resolve(env[ref.replace(/^env:/, "")]),
});

/** Provider-agnostic runtime from the generated contracts for `APORIA_PROFILE` (default `local`). Shared by L1 and L2. */
export function runtimeFromEnv(env: Env): EnvRuntime {
  const setup = setupProfile(profileFromEnv(env));
  const providers = createAiSdkProviders(setup.catalog, { secrets: envSecrets(env) });
  const runtime = createModelRuntime({ registry: setup.registry, providers, policy: setup.policy });
  return { runtime, profile: setup.profile, privacy: setup.privacy, timeoutScale: setup.catalog.timeoutScale };
}
