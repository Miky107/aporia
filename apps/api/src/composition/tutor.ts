import { createTutor, type Tutor } from "@aporia/tutor";
import { systemClock, type ModelRuntime } from "@aporia/model-runtime";
import type { Persistence } from "../ports/persistence.js";
import type { IdGenerator } from "../ports/runtime.js";
import type { ProfileName } from "./model-runtime.js";

type Tenancy = NonNullable<Parameters<typeof createTutor>[0]["tenancy"]>;

const NO_BUDGET = { limitMicroUsd: null, spentMicroUsd: 0, reservedMicroUsd: 0 } as const;

/** The local profile never leaves the machine; every other profile may use cloud providers. */
export function tenancyFor(profile: ProfileName): Tenancy {
  return profile === "local"
    ? { mode: "local", privacy: "local_only", budget: NO_BUDGET }
    : { mode: "cloud", privacy: "cloud", budget: NO_BUDGET };
}

export interface TutorWiring {
  readonly runtime: ModelRuntime;
  readonly persistence: Persistence;
  readonly ids: IdGenerator;
  readonly profile: ProfileName;
}

/** The tutor on the chosen runtime and stores. Events are stamped by the api's event store, then forwarded untouched. */
export function composeTutor({ runtime, persistence, ids, profile }: TutorWiring): Tutor {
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
    tenancy: tenancyFor(profile),
  });
}
