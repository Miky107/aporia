import { createTutor, scaledTurnLimits, type Tutor } from "@aporia/tutor";
import { privacyForProfile, systemClock, type ModelRuntime } from "@aporia/model-runtime";
import type { Persistence } from "../ports/persistence.js";
import type { IdGenerator } from "../ports/runtime.js";
import type { ProfileName } from "./model-runtime.js";

type Tenancy = NonNullable<Parameters<typeof createTutor>[0]["tenancy"]>;

const NO_BUDGET = { limitMicroUsd: null, spentMicroUsd: 0, reservedMicroUsd: 0 } as const;

/**
 * The local profile routes through the `dev` candidate lists and every other profile through `cloud`.
 * Privacy comes from the profile's contract: a profile that admits cloud-hosted models is `cloud`, otherwise `local_only`.
 */
export function tenancyFor(profile: ProfileName, allowPrivacy: readonly string[]): Tenancy {
  return {
    mode: profile === "local" ? "local" : "cloud",
    privacy: privacyForProfile(allowPrivacy),
    budget: NO_BUDGET,
  };
}

export interface TutorWiring {
  readonly runtime: ModelRuntime;
  readonly persistence: Persistence;
  readonly ids: IdGenerator;
  readonly profile: ProfileName;
  /** The selected profile's `allowPrivacy` from the generated contract. */
  readonly allowPrivacy: readonly string[];
  /** The catalog's latency scale; stretches the turn's soft deadline and hard abort. */
  readonly timeoutScale: number;
}

/** The tutor on the chosen runtime and stores. Events are stamped by the api's event store, then forwarded untouched. */
export function composeTutor({ runtime, persistence, ids, profile, allowPrivacy, timeoutScale }: TutorWiring): Tutor {
  const { tutor } = persistence;
  return createTutor({
    runtime,
    events: persistence.events,
    moments: tutor.moments,
    graph: tutor.graph,
    context: tutor.context,
    scheduler: tutor.scheduler,
    assessments: tutor.assessments,
    clock: systemClock,
    newId: () => ids.next(),
    tenancy: tenancyFor(profile, allowPrivacy),
    limits: scaledTurnLimits(timeoutScale),
  });
}
