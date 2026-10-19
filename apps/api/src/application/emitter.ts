import type { JsonRecord } from "../domain/json.js";
import type { SessionEvent } from "../domain/events/event.js";
import type { Ports } from "../ports/runtime.js";

export interface EmitInput {
  readonly sessionId: string;
  readonly turnId: string;
  readonly type: string;
  readonly body: JsonRecord;
}

export interface Emitter {
  /** Persists the event with its per-session seq, then publishes it to the bus. */
  emit(input: EmitInput): Promise<SessionEvent>;
}

export function createEmitter(ports: Pick<Ports, "events" | "bus" | "clock">): Emitter {
  return {
    emit: async (input) => {
      const event = await ports.events.append({ ...input, ts: ports.clock.now() });
      ports.bus.publish(event);
      return event;
    },
  };
}
