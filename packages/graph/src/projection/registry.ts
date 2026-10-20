import type { GraphDelta } from "../delta.js";
import type { GraphWriter } from "../ports/writer.js";
import type { EventProjector, ProjectableEvent, ProjectionStore } from "../ports/projection.js";
import { evidenceProjector } from "./evidence.js";
import { misconceptionProjector } from "./misconception.js";

// Declarative registry: adding an event type to the projection is one line here.
const PROJECTORS: readonly EventProjector[] = [evidenceProjector, misconceptionProjector];

export type ProjectorRegistry = ReadonlyMap<string, EventProjector>;

export function createRegistry(projectors: readonly EventProjector[] = PROJECTORS): ProjectorRegistry {
  return new Map(projectors.map((projector) => [projector.type, projector]));
}

export const defaultRegistry: ProjectorRegistry = createRegistry();

export interface ProjectionRunnerDeps {
  readonly store: ProjectionStore;
  readonly writer: GraphWriter;
  readonly registry?: ProjectorRegistry;
}

export interface ProjectionRunner {
  // Event hook: load the touched rows, derive deltas, write them, advance the cursor. Event types with
  // no projector are no-ops that still advance the cursor. Run inside the append transaction.
  project(event: ProjectableEvent): Promise<readonly GraphDelta[]>;
}

export function createProjectionRunner({ store, writer, registry = defaultRegistry }: ProjectionRunnerDeps): ProjectionRunner {
  return {
    async project(event) {
      const projector = registry.get(event.type);
      const deltas = projector === undefined ? [] : projector.apply(event, await store.load(event, projector.plan(event)));
      if (deltas.length > 0) {
        await writer.apply(event.learnerId, deltas);
      }
      await store.advanceCursor(event.learnerId, event.id);
      return deltas;
    },
  };
}
