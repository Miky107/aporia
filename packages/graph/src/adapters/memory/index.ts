import { createProjectionRunner, type ProjectionRunner } from "../../projection/registry.js";
import type { GraphReader } from "../../ports/reader.js";
import type { ProjectableEvent } from "../../ports/projection.js";
import type { GraphWriter } from "../../ports/writer.js";
import { createMemoryReader } from "./reader.js";
import { createMemoryStore } from "./store.js";
import { createState, emptyCurriculum, type MemoryCurriculum, type MemoryGraphState, type MemoryMoment } from "./types.js";
import { createMemoryWriter } from "./writer.js";

export type { MemoryCurriculum, MemoryGraphState, MemoryMoment } from "./types.js";

export interface MemoryGraphOptions {
  readonly curriculum?: MemoryCurriculum;
  readonly moments?: readonly MemoryMoment[];
  // Contract of the event's session; defaults to none (no frontier).
  readonly contractOf?: (event: ProjectableEvent) => string | null;
}

export interface MemoryGraph {
  readonly state: MemoryGraphState;
  readonly reader: GraphReader;
  readonly writer: GraphWriter;
  readonly runner: ProjectionRunner;
}

// In-memory adapters for every port, wired together; the reference implementation the db adapter must match.
export function createMemoryGraph(options: MemoryGraphOptions = {}): MemoryGraph {
  const curriculum = options.curriculum ?? emptyCurriculum();
  const state = createState(options.moments);
  const reader = createMemoryReader(state, curriculum);
  const writer = createMemoryWriter(state);
  const store = createMemoryStore(state, curriculum, options.contractOf ?? (() => null));
  return { state, reader, writer, runner: createProjectionRunner({ store, writer }) };
}
