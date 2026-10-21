import { canonicalKeyOf } from "@aporia/graph";
import {
  createChallengeTrack,
  type ChallengeTrack,
} from "../../domain/challenge/challenge-track.js";
import { gatedDueAt, recallFor } from "../../domain/challenge/interleave.js";
import type { ReviewItem } from "../../domain/review/review-item.js";
import { truncate } from "../../domain/text.js";
import type { Thread } from "../../domain/thread/thread.js";
import { DEFAULT_THREAD_LANG, nextUtcMidnight } from "../notebook-jobs.js";
import {
  CHALLENGE_SYNC_JOB,
  type ChallengeDeps,
  enqueueChallengePrepare,
  enqueueChallengeSync,
} from "./deps.js";

const DAY_MS = 86_400_000;
/** New tracks one sync opens; a larger backlog of worked concepts is picked up by the next day's run. */
export const NEW_TRACKS_PER_SYNC = 20;
/** A track is prepared this long before it is due, so the problem is ready when the person arrives. */
export const PREPARE_AHEAD_MS = DAY_MS;
const LABEL_MAX = 80;
/** Figures one naming call reads; the rest of a long thread is named by the next day's run. */
const NAME_BATCH = 20;
const TITLE_MAX = 160;
const GOAL_MAX = 600;

/** A worked concept: where it was worked and, when known, the moment it came from. */
interface Worked {
  readonly key: string;
  readonly label: string;
  readonly threadId: string;
  readonly momentId: string | null;
}

interface Figure {
  readonly id: string;
  readonly title: string;
}

const sameText = (a: string, b: string): boolean =>
  a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

/**
 * Names the concept each unnamed figure teaches (challenge.name), in the thread language. A label that only repeats
 * the figure title is dropped: a track never carries a figure title. A failed call names nothing this run.
 */
async function nameFigures(
  deps: ChallengeDeps,
  thread: Thread,
  figures: readonly Figure[],
): Promise<Map<string, string>> {
  const batch = figures.slice(0, NAME_BATCH);
  if (batch.length === 0) return new Map();
  try {
    const named = await deps.model.nameConcepts({
      lang: thread.lang ?? DEFAULT_THREAD_LANG,
      goal: truncate(thread.goal, GOAL_MAX),
      moments: batch.map((figure) => truncate(figure.title, TITLE_MAX)),
    });
    return new Map(
      named.concepts.flatMap(({ index, label }) => {
        const figure = batch[index];
        const clean = truncate(label, LABEL_MAX).trim();
        return figure === undefined || clean.length === 0 || sameText(clean, figure.title)
          ? []
          : [[figure.id, clean] as const];
      }),
    );
  } catch (error) {
    deps.logger.warn(
      { ownerId: thread.ownerId, threadId: thread.id, error: String(error) },
      "challenge.name failed",
    );
    return new Map();
  }
}

/** Each figure's concept: its stored link or track label, else the name challenge.name gives it. */
async function workedFromFigures(
  deps: ChallengeDeps,
  ownerId: string,
  thread: Thread,
): Promise<Worked[]> {
  const moments = await deps.moments.listByThread(ownerId, thread.id);
  const linked = await Promise.all(
    moments.map(async (moment) => ({
      moment,
      label: await deps.concepts.conceptForMoment(ownerId, moment.id),
    })),
  );
  const named = await nameFigures(
    deps,
    thread,
    linked.flatMap(({ moment, label }) =>
      label === null ? [{ id: moment.id, title: moment.title }] : [],
    ),
  );
  return linked.flatMap(({ moment, label }) => {
    const found = truncate(label ?? named.get(moment.id) ?? "", LABEL_MAX).trim();
    const key = canonicalKeyOf(found);
    return key === null || found.length === 0
      ? []
      : [{ key, label: found, threadId: thread.id, momentId: moment.id }];
  });
}

async function workedInThread(
  deps: ChallengeDeps,
  ownerId: string,
  thread: Thread,
): Promise<Worked[]> {
  const fromFigures = await workedFromFigures(deps, ownerId, thread);
  // Coverage names concepts the tutor worked without a figure of their own; only a key something names opens a track.
  const marks = await deps.coverage.listForThread(ownerId, thread.id);
  const fromCoverage = await Promise.all(
    marks.map(async (mark) => ({
      key: mark.conceptKey,
      label: await deps.concepts.labelFor(ownerId, thread.id, mark.conceptKey),
      threadId: thread.id,
      momentId: null,
    })),
  );
  const named = fromCoverage.flatMap(({ label, ...rest }) =>
    label === null || label.length === 0 ? [] : [{ ...rest, label: truncate(label, LABEL_MAX) }],
  );
  return [...fromFigures, ...named];
}

/** Opens a track for each worked concept that has none yet, oldest threads first, at most NEW_TRACKS_PER_SYNC. */
async function openTracks(
  deps: ChallengeDeps,
  ownerId: string,
  known: Set<string>,
): Promise<number> {
  const threads = [...(await deps.threads.listByOwner(ownerId))].reverse();
  let opened = 0;
  for (const thread of threads) {
    for (const worked of await workedInThread(deps, ownerId, thread)) {
      if (opened >= NEW_TRACKS_PER_SYNC) return opened;
      if (known.has(worked.key)) continue;
      known.add(worked.key);
      const track = createChallengeTrack({
        id: deps.ids.next(),
        ownerId,
        threadId: worked.threadId,
        conceptKey: worked.key,
        conceptLabel: worked.label,
        momentId: worked.momentId,
        now: deps.clock.now(),
      });
      await deps.challenges.ensure(track);
      opened += 1;
    }
  }
  return opened;
}

/** Applies the recall gate to an unprepared track and queues its problem once it is close to due. */
async function scheduleTrack(
  deps: ChallengeDeps,
  track: ChallengeTrack,
  input: { readonly recalls: readonly ReviewItem[]; readonly now: Date },
): Promise<boolean> {
  if (track.current !== null) return false;
  const dueAt = gatedDueAt(track, recallFor(track, input.recalls));
  if (dueAt.getTime() !== track.dueAt.getTime()) await deps.challenges.save({ ...track, dueAt });
  if (dueAt.getTime() > input.now.getTime() + PREPARE_AHEAD_MS) return false;
  await enqueueChallengePrepare(deps.jobs, track.ownerId, track);
  return true;
}

async function recallsOf(deps: ChallengeDeps, ownerId: string): Promise<ReviewItem[]> {
  const items: ReviewItem[] = [];
  let cursor: string | null = null;
  do {
    const page = await deps.reviews.listPage(ownerId, { limit: 100, cursor });
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor !== null);
  return items;
}

/**
 * The daily challenge sync of one owner: opens tracks for newly worked concepts (from figures and from coverage, not
 * only pinned figures), gates each first challenge behind solid recall, queues the problems that are close to due,
 * and schedules the next day's run while the owner has tracks. Idempotent: a rerun opens and queues nothing twice.
 */
export async function syncChallenges(deps: ChallengeDeps, ownerId: string): Promise<null> {
  const now = deps.clock.now();
  const before = await deps.challenges.list(ownerId);
  const opened = await openTracks(deps, ownerId, new Set(before.map((track) => track.conceptKey)));
  const tracks = opened === 0 ? before : await deps.challenges.list(ownerId);
  const recalls = await recallsOf(deps, ownerId);
  let queued = 0;
  for (const track of tracks) if (await scheduleTrack(deps, track, { recalls, now })) queued += 1;
  deps.logger.info({ ownerId, opened, queued, tracks: tracks.length }, CHALLENGE_SYNC_JOB);
  if (tracks.length > 0) await enqueueChallengeSync(deps.jobs, ownerId, nextUtcMidnight(now));
  return null;
}
