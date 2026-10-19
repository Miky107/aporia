import type { Ports } from "../../ports/runtime.js";
import { createMemoryEventBus } from "./event-bus.js";
import { createMemoryEventLog } from "./event-log.js";
import { createMemoryMomentRepository } from "./moment-repository.js";
import { createMemorySessionRepository } from "./session-repository.js";
import { createMemoryThreadRepository } from "./thread-repository.js";
import { createMemoryTurnRepository } from "./turn-repository.js";

export type StoragePorts = Omit<Ports, "clock" | "ids">;

export function createMemoryPorts(): StoragePorts {
  return {
    threads: createMemoryThreadRepository(),
    sessions: createMemorySessionRepository(),
    turns: createMemoryTurnRepository(),
    moments: createMemoryMomentRepository(),
    events: createMemoryEventLog(),
    bus: createMemoryEventBus(),
  };
}
