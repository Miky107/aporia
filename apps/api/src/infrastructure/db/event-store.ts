import type { SessionEvent } from "@aporia/core/generated";
import type { EventRecord, Repositories } from "@aporia/db";
import type { Clock, IdGenerator } from "../../ports/runtime.js";
import type { SessionEventStore } from "../../ports/session-events.js";
import { createKeyedMutex } from "../shared/keyed-mutex.js";
import type { Directory } from "./directory.js";
import type { MomentIdMap } from "./moment-id-map.js";

const SCHEMA_VERSION = "1";
const MOMENT_EVENTS: ReadonlySet<string> = new Set([
  "moment.pin",
  "moment.focus",
  "moment.unpin",
  "evidence.recorded",
]);

interface EventStoreDeps {
  readonly repos: Repositories;
  readonly directory: Directory;
  readonly clock: Clock;
  readonly eventIds: IdGenerator;
  readonly momentIds: MomentIdMap;
}

function seqOf(record: EventRecord): number | undefined {
  const seq = record.payload["seq"];
  return typeof seq === "number" ? seq : undefined;
}

/** Streamed events carry a numeric `seq`; internal ones (utterance, pins, focus) do not. */
function streamed(
  records: readonly EventRecord[],
): readonly { readonly seq: number; readonly record: EventRecord }[] {
  return records.flatMap((record) => {
    const seq = seqOf(record);
    return seq === undefined ? [] : [{ seq, record }];
  });
}

function translateMomentId(
  payload: Readonly<Record<string, unknown>>,
  type: string,
  ids: MomentIdMap,
): Record<string, unknown> {
  const momentId = payload["momentId"];
  if (!MOMENT_EVENTS.has(type) || typeof momentId !== "string") return { ...payload };
  return { ...payload, momentId: ids.toDb(momentId) ?? momentId };
}

function toSessionEvent(record: EventRecord): SessionEvent {
  return { event: record.type, data: record.payload } as SessionEvent;
}

/**
 * `SessionEventStore` over `repos.events`. `seq` lives in the payload (the table has no column for it): a
 * per-session counter starting at 0, initialised lazily from the stored events and serialised per session.
 */
export function createEventStore(deps: EventStoreDeps): SessionEventStore {
  const { repos, directory, clock, eventIds, momentIds } = deps;
  const serial = createKeyedMutex();
  const counters = new Map<string, number>();

  const nextSeq = async (ownerId: string, sessionId: string): Promise<number> => {
    const known = counters.get(sessionId);
    if (known !== undefined) return known;
    const stored = streamed(await repos.events.listBySession(ownerId, sessionId));
    return Math.max(-1, ...stored.map((entry) => entry.seq)) + 1;
  };

  return {
    append: (sessionId, draft) =>
      serial(sessionId, async () => {
        const ownerId = directory.sessionOwner(sessionId);
        const seq = await nextSeq(ownerId, sessionId);
        const data = {
          ...draft.data,
          schemaVersion: SCHEMA_VERSION,
          seq,
          ts: clock.now().toISOString(),
        };
        await repos.events.append(ownerId, {
          id: eventIds.next(),
          sessionId,
          type: draft.event,
          payload: data,
          causationId: null,
        });
        counters.set(sessionId, seq + 1);
        return { event: draft.event, data } as SessionEvent;
      }),
    after: async (sessionId, afterSeq, limit) => {
      const records = await repos.events.listBySession(
        directory.sessionOwner(sessionId),
        sessionId,
      );
      return streamed(records)
        .filter((entry) => entry.seq > afterSeq)
        .sort((a, b) => a.seq - b.seq)
        .slice(0, limit)
        .map((entry) => toSessionEvent(entry.record));
    },
    record: async (event) => {
      await repos.events.append(directory.sessionOwner(event.sessionId), {
        id: event.id ?? eventIds.next(),
        sessionId: event.sessionId,
        type: event.type,
        payload: translateMomentId(event.payload, event.type, momentIds),
        causationId: null,
      });
    },
  };
}
