import type { Moment } from "@aporia/core/generated";
import type { Repositories } from "@aporia/db";
import type { MomentStore } from "@aporia/tutor";
import type { Directory } from "./directory.js";
import type { MomentIdMap } from "./moment-id-map.js";
import { dbIdOf, isUuid, openPinNames, toPublicMoment } from "./moment-mapping.js";

interface MomentStoreDeps {
  readonly repos: Repositories;
  readonly directory: Directory;
  readonly ids: MomentIdMap;
}

/**
 * The tutor's `MomentStore` over `repos.moments`. Moments are append-only and the db assigns their id and
 * figure number, so the tutor's id is remembered in the (in-process) id map and a repeated `put` is a no-op.
 */
export function createMomentStore({ repos, directory, ids }: MomentStoreDeps): MomentStore {
  return {
    put: async (moment) => {
      if (ids.has(moment.id)) return;
      const ownerId = directory.sessionOwner(moment.sessionId);
      const row = await repos.moments.append(ownerId, {
        threadId: moment.threadId,
        sessionId: moment.sessionId,
        parentMomentId: moment.parentMomentId === null || moment.parentMomentId === undefined ? null : dbIdOf(ids, moment.parentMomentId),
        turnId: moment.turnId,
        title: moment.title,
        spec: moment.spec,
        userParams: moment.userParams,
        thumbRef: moment.thumbRef ?? null,
      });
      ids.link(moment.id, row.id);
      directory.rememberMoment(moment.id, ownerId);
      directory.rememberMoment(row.id, ownerId);
    },
    get: async (publicId): Promise<Moment | undefined> => {
      const ownerId = directory.findMomentOwner(publicId);
      const dbId = dbIdOf(ids, publicId);
      if (ownerId === undefined || !isUuid(dbId)) return undefined;
      const row = await repos.moments.findById(ownerId, dbId);
      if (row === null) return undefined;
      return toPublicMoment(row, ids, await openPinNames(repos, ownerId, row.threadId));
    },
    nextFigNumber: async (threadId) => {
      const ownerId = directory.thread(threadId).ownerId;
      const rows = await repos.moments.listByThread(ownerId, threadId);
      return Math.max(0, ...rows.map((row) => row.figNumber)) + 1;
    },
  };
}
