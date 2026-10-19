// TODO(@aporia/db): replace with Drizzle-backed repositories. This package must not import @aporia/db
// until the db package exposes its repositories. Every method rejects with `not_implemented`.
import { DomainError } from "../../domain/errors.js";
import type { StoragePorts } from "../memory/index.js";

function notImplemented(operation: string): Promise<never> {
  return Promise.reject(new DomainError("not_implemented", `db adapter: ${operation} is not implemented`));
}

export function createDbPlaceholderPorts(): StoragePorts {
  return {
    threads: {
      save: () => notImplemented("threads.save"),
      findById: () => notImplemented("threads.findById"),
      listByOwner: () => notImplemented("threads.listByOwner"),
    },
    sessions: {
      save: () => notImplemented("sessions.save"),
      findById: () => notImplemented("sessions.findById"),
    },
    turns: {
      insertIfAbsent: () => notImplemented("turns.insertIfAbsent"),
      findByClientSeq: () => notImplemented("turns.findByClientSeq"),
    },
    moments: {
      save: () => notImplemented("moments.save"),
      findById: () => notImplemented("moments.findById"),
      listByThread: () => notImplemented("moments.listByThread"),
    },
    events: {
      append: () => notImplemented("events.append"),
      list: () => notImplemented("events.list"),
    },
    bus: {
      publish: () => undefined,
      subscribe: () => () => undefined,
    },
  };
}
