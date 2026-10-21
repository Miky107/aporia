import type { ChallengeReply, ChallengeReplyInput } from "@aporia/core/generated";
import { challengeMoves, checkAnswer, citedStep, workShown } from "@aporia/tutor";
import {
  afterAttempt,
  type ChallengeSpec,
  type ChallengeTrack,
  type ChallengeVerifier,
  helpLevelOf,
} from "../../domain/challenge/challenge-track.js";
import { DomainError, invalid, notFound } from "../../domain/errors.js";
import { EVIDENCE_RECORDED_EVENT } from "../../domain/events/catalog.js";
import type { RetentionOutcome } from "../../domain/retention/grading.js";
import { replyModeFor, type ReplyMode } from "../../domain/review/reply-mode.js";
import { DEFAULT_THREAD_LANG } from "../notebook-jobs.js";
import { type ChallengeDeps, enqueueChallengePrepare } from "./deps.js";
import { checkedOutcome, lookNextOf } from "./outcome.js";

/** The reply to one attempt: what to look at next, never a verdict. The outcome and the schedule stay on the server. */
export interface ChallengeAttemptReply {
  readonly challengeId: string;
  readonly reply: string;
  readonly mode: ReplyMode;
  readonly nextDueAt: Date;
  /** Set when the person seemed stuck: the thread and concept to go over together, offered after the attempt is stored. */
  readonly guided: { readonly threadId: string; readonly conceptLabel: string } | null;
}

const EVIDENCE_OUTCOME: Readonly<Record<RetentionOutcome, string>> = {
  full: "consistent",
  partial: "partial",
  none: "tension",
  unclear: "inconclusive",
};
const CONFIDENCE = { low: 0.4, medium: 0.7, high: 0.9 } as const;

/** independent_autonomy: a reply that used a move outside the allowed set is asked for once more, then refused. */
async function replyWithin(
  deps: ChallengeDeps,
  input: ChallengeReplyInput,
): Promise<ChallengeReply> {
  for (let tries = 0; tries < 2; tries += 1) {
    const reply = await deps.model.replyToChallenge(input);
    if (input.moves.includes(reply.move)) return reply;
  }
  throw new Error("challenge.reply used a move outside the allowed set");
}

async function sessionFor(deps: ChallengeDeps, track: ChallengeTrack): Promise<string> {
  const sessions = await deps.sessions.listByThread(track.ownerId, track.threadId);
  return (sessions.at(-1) ?? (await deps.sessions.start(track.ownerId, track.threadId))).id;
}

/**
 * The attempt as evidence (ADR-008/023). knIds name the concept's knowledge node, so the db projection updates mastery
 * and assessment_evidence (transfer_ratio, retention_7d/30d). The coverage ledger marks independent only at helpLevel 0.
 */
async function recordEvidence(
  deps: ChallengeDeps,
  track: ChallengeTrack,
  input: {
    readonly spec: ChallengeSpec;
    readonly outcome: RetentionOutcome;
    readonly verifier: ChallengeVerifier;
    readonly certainty: keyof typeof CONFIDENCE;
  },
): Promise<void> {
  const { spec } = input;
  const knId = await deps.conceptNodes.nodeFor(track.ownerId, track.conceptKey, track.conceptLabel);
  await deps.events.record({
    sessionId: await sessionFor(deps, track),
    type: EVIDENCE_RECORDED_EVENT,
    payload: {
      kcIds: [track.conceptKey],
      knIds: [knId],
      conceptKeys: [track.conceptKey],
      kind: spec.kind,
      outcome: EVIDENCE_OUTCOME[input.outcome],
      weight: 1,
      confidence: CONFIDENCE[input.certainty],
      helpLevel: helpLevelOf(spec.support),
      itemHash: spec.itemHash,
      verifier: input.verifier,
      challengeId: track.id,
      ...(track.momentId === null ? {} : { momentId: track.momentId }),
    },
  });
}

async function requirePrepared(
  deps: ChallengeDeps,
  ownerId: string,
  challengeId: string,
): Promise<{ readonly track: ChallengeTrack; readonly spec: ChallengeSpec }> {
  const track = await deps.challenges.get(ownerId, challengeId);
  if (track === null) throw notFound("challenge");
  if (track.current === null) throw new DomainError("conflict", "challenge has no problem yet");
  return { track, spec: track.current };
}

/**
 * Compares the final result with the private answer key, reads the attempt knowing that outcome, replies without a
 * verdict, then stores the new schedule and the evidence. Model calls come first, so a failed call stores nothing. An unclear attempt changes
 * nothing: the same problem stays and the reply asks one question.
 */
export async function attemptChallenge(
  deps: ChallengeDeps,
  ownerId: string,
  input: { readonly challengeId: string; readonly answer: string; readonly now: Date },
): Promise<ChallengeAttemptReply> {
  const answer = input.answer.trim();
  if (answer.length === 0) throw invalid("answer must not be empty");
  const { track, spec } = await requirePrepared(deps, ownerId, input.challengeId);
  const lang = track.lang ?? DEFAULT_THREAD_LANG;
  const facts = { resultCheck: checkAnswer(spec.check, answer), workShown: workShown(answer) };
  const reading = await deps.model.interpretChallenge({
    answer,
    frame: spec.frame,
    lang,
    lookFor: [...spec.lookFor],
    problem: spec.problem,
    ...facts,
  });
  const { outcome, verifier, criteriaMet } = checkedOutcome(spec, reading, facts);
  const mode = replyModeFor(outcome);
  const offerGuided = outcome !== "unclear" && (reading.stuck || outcome === "none");
  const reply = await replyWithin(deps, {
    answer,
    clarificationHint: reading.clarificationHint,
    focus: citedStep(answer, reading.step, facts.resultCheck),
    frame: spec.frame,
    lang,
    lookNext: outcome === "unclear" ? null : lookNextOf(spec, criteriaMet),
    mode,
    moves: challengeMoves(spec.support),
    offerGuided,
    problem: spec.problem,
    resultCheck: facts.resultCheck,
  });
  const updated = afterAttempt(track, {
    outcome,
    certainty: reading.certainty,
    verifier,
    at: input.now,
  });
  if (updated !== track) {
    await deps.challenges.save(updated);
    await recordEvidence(deps, track, { spec, outcome, verifier, certainty: reading.certainty });
    await enqueueChallengePrepare(deps.jobs, ownerId, updated);
  }
  return {
    challengeId: track.id,
    reply: reply.reply,
    mode,
    nextDueAt: updated.dueAt,
    guided: offerGuided ? { threadId: track.threadId, conceptLabel: track.conceptLabel } : null,
  };
}
