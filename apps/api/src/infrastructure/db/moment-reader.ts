import type { Repositories } from "@aporia/db";
import type { MomentPinReader, MomentReader } from "../../ports/repositories.js";
import type { Directory } from "./directory.js";
import type { MomentIdMap } from "./moment-id-map.js";
import { dbIdOf, isUuid, openPinNames, toMomentPin, toMomentRef } from "./moment-mapping.js";

interface ReaderDeps {
  readonly repos: Repositories;
  readonly directory: Directory;
  readonly ids: MomentIdMap;
}

/** Api read side of moments: ids leave as public (tutor) ids whenever the map knows them. */
export function createMomentReader({ repos, directory, ids }: ReaderDeps): MomentReader {
  return {
    findById: async (ownerId, publicId) => {
      const dbId = dbIdOf(ids, publicId);
      if (!isUuid(dbId)) return undefined;
      const row = await repos.moments.findById(ownerId, dbId);
      if (row === null) return undefined;
      directory.rememberMoment(row.id, ownerId);
      return toMomentRef(row, ids, await openPinNames(repos, ownerId, row.threadId));
    },
    listByThread: async (ownerId, threadId) => {
      const [rows, names] = await Promise.all([repos.moments.listByThread(ownerId, threadId), openPinNames(repos, ownerId, threadId)]);
      rows.forEach((row) => {
        directory.rememberMoment(row.id, ownerId);
      });
      return rows.map((row) => toMomentRef(row, ids, names));
    },
  };
}

export function createMomentPinReader(repos: Repositories, ids: MomentIdMap): MomentPinReader {
  return {
    listByThread: async (ownerId, threadId) => {
      const pins = await repos.pins.listOpenByThread(ownerId, threadId);
      return pins.map((pin) => toMomentPin(pin, ids));
    },
  };
}
