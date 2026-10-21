import { createHash } from "node:crypto";
import type { ChallengeDraft, ChallengeWriteInput } from "@aporia/core/generated";
import { answerKeyOf, draftProblems, frameForMode, groundedValue } from "@aporia/tutor";
import {
  type ChallengeSpec,
  type ChallengeTrack,
  kindFor,
} from "../../domain/challenge/challenge-track.js";
import { truncate } from "../../domain/text.js";
import type { Thread } from "../../domain/thread/thread.js";
import { DEFAULT_THREAD_LANG, learnerWordsOf } from "../notebook-jobs.js";
import { CHALLENGE_PREPARE_JOB, type ChallengeDeps } from "./deps.js";

/** Drafts the writer may produce before the round is left for the next sync; each is checked by tools, not trusted. */
export const WRITE_ATTEMPTS = 3;
const WORDS_MAX = 400;
const TITLE_MAX = 120;
const PREVIOUS_TEXT_MAX = 600;
/** What a retry hears about the draft that was rejected: its problem and the first few reasons, never the whole draft. */
const REPAIR_PROBLEM_MAX = 600;
const REPAIR_REASONS_MAX = 4;
const REPAIR_REASON_LENGTH_MAX = 40;

export function itemHashOf(problem: string): string {
  return createHash("sha256").update(problem).digest("hex").slice(0, 32);
}

async function writeInputOf(
  deps: ChallengeDeps,
  track: ChallengeTrack,
  thread: Thread,
): Promise<ChallengeWriteInput> {
  const moment =
    track.momentId === null
      ? undefined
      : await deps.moments.findById(track.ownerId, track.momentId);
  const words = await learnerWordsOf(
    { store: deps.store, events: deps.learnerEvents },
    track.ownerId,
    moment?.turnId,
  );
  return {
    conceptLabel: track.conceptLabel,
    // Only the thread's stance shapes the problem: learn/practice a problem, studio a constraint, research a test
    // design, debug a fault (agent b owns how the mode is inferred).
    frame: frameForMode(thread.mode),
    kind: kindFor(track),
    lang: thread.lang ?? DEFAULT_THREAD_LANG,
    level: track.level,
    mode: thread.mode,
    original: {
      learnerWords: words.slice(0, 3).map((text) => truncate(text, WORDS_MAX)),
      title: truncate(moment?.title ?? track.conceptLabel, TITLE_MAX),
    },
    previous: track.previous.map((text) => truncate(text, PREVIOUS_TEXT_MAX)),
    repair: null,
    support: track.support,
  };
}

/** The draft as a stored problem, or null when its value cannot be grounded. The caller has already run `draftProblems`. */
function specOf(input: ChallengeWriteInput, draft: ChallengeDraft): ChallengeSpec | null {
  const grounded = groundedValue(draft);
  if (!grounded.ok) return null;
  const expr = draft.answer?.claim.grounding.expr;
  return {
    kind: input.kind,
    frame: input.frame,
    level: input.level,
    support: input.support,
    problem: draft.problem,
    lookFor: draft.lookFor,
    answer:
      grounded.value === null || expr === undefined
        ? null
        : { expr, value: grounded.value, unit: draft.answer?.unit ?? null },
    check: answerKeyOf(draft),
    setting: draft.setting,
    itemHash: itemHashOf(draft.problem),
  };
}

/** The rejected draft as repair input for the next try: bounded, and null when no reason can be given. */
function repairOf(
  draft: ChallengeDraft,
  problems: readonly string[],
): ChallengeWriteInput["repair"] {
  const reasons = problems
    .filter((code) => code.length <= REPAIR_REASON_LENGTH_MAX)
    .slice(0, REPAIR_REASONS_MAX);
  return reasons.length === 0
    ? null
    : { problem: truncate(draft.problem, REPAIR_PROBLEM_MAX), reasons };
}

/**
 * Writes the next problem of one track. A prepared track or one of an archived thread is left alone, so a rerun
 * changes nothing. When every draft fails its checks the track stays unprepared and the next sync queues it again.
 */
export async function prepareChallenge(
  deps: ChallengeDeps,
  ownerId: string,
  challengeId: string,
): Promise<null> {
  const track = await deps.challenges.get(ownerId, challengeId);
  if (track === null || track.current !== null) return null;
  const thread = await deps.threads.findById(ownerId, track.threadId);
  if (thread === undefined || thread.state === "archived") return null;
  const input = await writeInputOf(deps, track, thread);
  const rejected: string[] = [];
  let attemptInput = input;
  for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt += 1) {
    const draft = await deps.model.writeChallenge(attemptInput);
    const problems = draftProblems(attemptInput, draft);
    const spec = problems.length === 0 ? specOf(attemptInput, draft) : null;
    if (spec !== null) {
      await deps.challenges.save({ ...track, current: spec, lang: input.lang });
      return null;
    }
    rejected.push(...problems.slice(0, 2));
    // A retry is told why the last draft failed, so it changes the problem instead of drawing the same one again.
    attemptInput = { ...input, repair: repairOf(draft, problems) };
  }
  deps.logger.warn(
    { ownerId, challengeId, rejected },
    `${CHALLENGE_PREPARE_JOB}: no draft passed its checks`,
  );
  return null;
}
