import { type HandlerRegistry, defaultRegistry } from "./registry";
import type { ProjectableEvent, ProjectionStore } from "./types";

// Projects one event: preload (O(touched)), pure handler, apply deltas, advance cursor. The store is expected
// to share the caller's transaction, so the projection commits or rolls back together with the event append.
export async function projectEvent(
  store: ProjectionStore,
  event: ProjectableEvent,
  registry: HandlerRegistry = defaultRegistry,
): Promise<void> {
  const handler = registry.get(event.type);
  if (handler !== undefined) {
    const context = await store.load(event, handler.plan(event));
    await store.apply(event.learnerId, handler.apply(context));
  }
  await store.advanceCursor(event.learnerId, event.id);
}
