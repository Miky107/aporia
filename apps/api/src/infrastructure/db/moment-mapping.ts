import type { Moment as PublicMoment } from "@aporia/core/generated";
import type { Moment as DbMoment, MomentPin as DbPin, Repositories } from "@aporia/db";
import type { MomentRef } from "../../domain/moment/moment.js";
import type { MomentPin } from "../../domain/moment/pin.js";
import type { MomentIdMap } from "./moment-id-map.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Ids that are not uuids cannot exist in the db; asking for them would raise a cast error instead of a miss. */
export function isUuid(value: string): boolean {
  return UUID.test(value);
}

export const publicIdOf = (ids: MomentIdMap, dbId: string): string => ids.toPublic(dbId) ?? dbId;
export const dbIdOf = (ids: MomentIdMap, publicId: string): string => ids.toDb(publicId) ?? publicId;

export function pinNames(pins: readonly DbPin[]): ReadonlyMap<string, string> {
  return new Map(pins.map((pin) => [pin.momentId, pin.name]));
}

export function toMomentRef(row: DbMoment, ids: MomentIdMap, names: ReadonlyMap<string, string>): MomentRef {
  return {
    id: publicIdOf(ids, row.id),
    threadId: row.threadId,
    sessionId: row.sessionId,
    turnId: row.turnId,
    title: row.title,
    figNumber: row.figNumber,
    pinnedName: names.get(row.id) ?? null,
  };
}

export function toPublicMoment(row: DbMoment, ids: MomentIdMap, names: ReadonlyMap<string, string>): PublicMoment {
  return {
    id: publicIdOf(ids, row.id),
    threadId: row.threadId,
    sessionId: row.sessionId,
    parentMomentId: row.parentMomentId === null ? null : publicIdOf(ids, row.parentMomentId),
    turnId: row.turnId,
    title: row.title,
    figNumber: row.figNumber,
    pinnedName: names.get(row.id) ?? null,
    thumbRef: row.thumbRef,
    activityId: null,
    spec: row.spec as PublicMoment["spec"],
    userParams: row.userParams,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toMomentPin(pin: DbPin, ids: MomentIdMap): MomentPin {
  return { momentId: publicIdOf(ids, pin.momentId), threadId: pin.threadId, name: pin.name, pinnedAt: pin.pinnedAt };
}

export async function openPinNames(repos: Repositories, ownerId: string, threadId: string): Promise<ReadonlyMap<string, string>> {
  return pinNames(await repos.pins.listOpenByThread(ownerId, threadId));
}
