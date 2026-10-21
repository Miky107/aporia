import type { ChallengeTrack as DbChallengeTrack, Repositories } from "@aporia/db";
import type { ChallengeTrack } from "../../domain/challenge/challenge-track.js";
import type { ChallengeStore } from "../../ports/challenges.js";
import { historyFrom, historyRows, previousFromJson, specFromJson } from "./challenge-codec.js";
import type { MomentIdMap } from "./moment-id-map.js";
import { dbIdOf, isUuid, publicIdOf } from "./moment-mapping.js";
import { cardOf, stateOf } from "./review-store.js";

export interface DbChallengeStoreDeps {
  readonly repos: Repositories;
  readonly ids: MomentIdMap;
}

function toDomain(row: DbChallengeTrack, ownerId: string, ids: MomentIdMap): ChallengeTrack {
  const current = specFromJson(row.spec);
  return {
    id: row.id,
    ownerId,
    threadId: row.threadId,
    conceptKey: row.conceptKey,
    conceptLabel: row.conceptLabel,
    momentId: row.momentId === null ? null : publicIdOf(ids, row.momentId),
    stage: row.stage,
    level: row.level,
    support: row.support,
    card: cardOf(row.fsrsState),
    dueAt: row.dueAt,
    lang: current === null ? null : row.lang,
    current,
    previous: previousFromJson(row.previous),
    history: historyFrom(row.history),
    createdAt: row.createdAt,
  };
}

/** A momentId that maps to no db moment uuid is dropped: the track still works from its concept label. */
function dbMomentOf(ids: MomentIdMap, momentId: string | null): string | null {
  if (momentId === null) return null;
  const dbId = dbIdOf(ids, momentId);
  return isUuid(dbId) ? dbId : null;
}

/** Challenge tracks in interaction.challenges; the problem and earlier problems are sealed at rest by the repository. */
export function createDbChallengeStore(deps: DbChallengeStoreDeps): ChallengeStore {
  const { repos, ids } = deps;
  const challenges = repos.challenges;
  return {
    ensure: async (track) => {
      const row = await challenges.ensure(track.ownerId, {
        ...(isUuid(track.id) ? { id: track.id } : {}),
        threadId: track.threadId,
        conceptKey: track.conceptKey,
        conceptLabel: track.conceptLabel,
        momentId: dbMomentOf(ids, track.momentId),
        stage: track.stage,
        level: track.level,
        support: track.support,
        fsrsState: stateOf(track.card),
        dueAt: track.dueAt,
      });
      return toDomain(row, track.ownerId, ids);
    },
    get: async (ownerId, id) => {
      if (!isUuid(id)) return null;
      const row = await challenges.get(ownerId, id);
      return row === null ? null : toDomain(row, ownerId, ids);
    },
    list: async (ownerId) =>
      (await challenges.list(ownerId)).map((row) => toDomain(row, ownerId, ids)),
    nextDue: async (ownerId, now) => {
      const row = await challenges.nextDue(ownerId, now);
      return row === null ? null : toDomain(row, ownerId, ids);
    },
    countDue: (ownerId, now) => challenges.countDue(ownerId, now),
    save: async (track) => {
      await challenges.update(track.ownerId, track.id, {
        stage: track.stage,
        level: track.level,
        support: track.support,
        fsrsState: stateOf(track.card),
        dueAt: track.dueAt,
        spec: track.current === null ? null : JSON.stringify(track.current),
        lang: track.current === null ? null : track.lang,
        previous: track.previous.length === 0 ? null : JSON.stringify(track.previous),
        history: historyRows(track.history),
      });
    },
    lastAttemptAt: (ownerId) => challenges.lastAttemptAt(ownerId),
  };
}
