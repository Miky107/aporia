import type { Moment } from "@aporia/core/generated";
import { pageNewestFirst } from "../../domain/cursor.js";
import type { MomentFigure, MomentPageReader } from "../../ports/moment-pages.js";
import { attempt, pinnedNameOf, toMomentRef, type MemoryTables } from "./tables.js";

export function createMemoryMomentPageReader(tables: MemoryTables): MomentPageReader {
  const figureOf = (moment: Moment): MomentFigure => ({
    ...toMomentRef(moment, pinnedNameOf(tables, moment)),
    createdAt: new Date(moment.createdAt),
    spec: moment.spec,
    userParams: moment.userParams,
  });
  const figuresOf = (ownerId: string, threadId: string): MomentFigure[] => {
    if (tables.threads.get(threadId)?.ownerId !== ownerId) return [];
    return (tables.momentsByThread.get(threadId) ?? []).map(figureOf);
  };
  return {
    listPage: (ownerId, threadId, request) =>
      attempt(() => pageNewestFirst(figuresOf(ownerId, threadId), request)),
    latest: (ownerId, threadId) =>
      Promise.resolve(
        pageNewestFirst(figuresOf(ownerId, threadId), { limit: 1, cursor: null }).items[0] ?? null,
      ),
  };
}
