import type { ChallengeTrack } from "../../domain/challenge/challenge-track.js";
import type { ChallengeStore } from "../../ports/challenges.js";
import type { MemoryTables } from "./tables.js";

const byDue = (a: ChallengeTrack, b: ChallengeTrack): number =>
  a.dueAt.getTime() - b.dueAt.getTime() || a.id.localeCompare(b.id);

/** Tracks are kept by id; every read filters by owner, so a foreign id behaves as a missing one. */
export function createMemoryChallengeStore(tables: MemoryTables): ChallengeStore {
  const tracksOf = (ownerId: string): ChallengeTrack[] =>
    [...tables.challenges.values()].filter((track) => track.ownerId === ownerId).sort(byDue);
  const dueOf = (ownerId: string, now: Date): ChallengeTrack[] =>
    tracksOf(ownerId).filter(
      (track) => track.current !== null && track.dueAt.getTime() <= now.getTime(),
    );
  return {
    ensure: (track) => {
      const existing = tracksOf(track.ownerId).find(
        (stored) => stored.conceptKey === track.conceptKey,
      );
      if (existing !== undefined) return Promise.resolve(existing);
      tables.challenges.set(track.id, track);
      return Promise.resolve(track);
    },
    get: (ownerId, id) => {
      const track = tables.challenges.get(id);
      return Promise.resolve(track?.ownerId === ownerId ? track : null);
    },
    list: (ownerId) => Promise.resolve(tracksOf(ownerId)),
    nextDue: (ownerId, now) => Promise.resolve(dueOf(ownerId, now)[0] ?? null),
    countDue: (ownerId, now) => Promise.resolve(dueOf(ownerId, now).length),
    // A missing or foreign track is left alone; the service checks ownership before it writes.
    save: (track) => {
      if (tables.challenges.get(track.id)?.ownerId === track.ownerId)
        tables.challenges.set(track.id, track);
      return Promise.resolve();
    },
    lastAttemptAt: (ownerId) => {
      const times = tracksOf(ownerId).flatMap((track) => {
        const at = track.history.at(-1)?.at;
        return at === undefined ? [] : [Date.parse(at)];
      });
      return Promise.resolve(times.length === 0 ? null : new Date(Math.max(...times)));
    },
  };
}
