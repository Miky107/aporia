import type { EventBus, EventListener } from "../../ports/event-bus.js";

export function createMemoryEventBus(): EventBus {
  const listeners = new Set<EventListener>();
  return {
    publish: (event) => {
      for (const listener of [...listeners]) listener(event);
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
