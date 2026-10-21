import type { Moment as PublicMoment } from "@aporia/core/generated";
import type { Moment as DbMoment, Repositories } from "@aporia/db";
import type { PageRequest } from "../../domain/cursor.js";
import type { MomentFigure, MomentPage, MomentPageReader } from "../../ports/moment-pages.js";
import type { MomentIdMap } from "./moment-id-map.js";
import { openPinNames, toMomentRef } from "./moment-mapping.js";

interface MomentPageDeps {
  readonly repos: Repositories;
  readonly ids: MomentIdMap;
}

/** Moments of a thread with their creation time, newest first. Pin names are read once per call. */
export function createDbMomentPageReader({ repos, ids }: MomentPageDeps): MomentPageReader {
  const toPage = (row: DbMoment, names: ReadonlyMap<string, string>): MomentPage => ({
    ...toMomentRef(row, ids, names),
    createdAt: row.createdAt,
  });
  const toFigure = (row: DbMoment, names: ReadonlyMap<string, string>): MomentFigure => ({
    ...toPage(row, names),
    spec: row.spec as PublicMoment["spec"],
    userParams: row.userParams,
  });
  return {
    listPage: async (ownerId, threadId, request: PageRequest) => {
      const [page, names] = await Promise.all([
        repos.moments.listPageByThread(ownerId, threadId, request),
        openPinNames(repos, ownerId, threadId),
      ]);
      return { items: page.items.map((row) => toPage(row, names)), nextCursor: page.nextCursor };
    },
    latest: async (ownerId, threadId) => {
      const [row, names] = await Promise.all([
        repos.moments.latestByThread(ownerId, threadId),
        openPinNames(repos, ownerId, threadId),
      ]);
      return row === null ? null : toFigure(row, names);
    },
  };
}
