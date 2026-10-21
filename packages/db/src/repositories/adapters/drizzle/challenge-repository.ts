import { and, asc, eq, isNotNull, lte, sql } from "drizzle-orm";
import type { AporiaDriverDb } from "../../../client";
import type { FieldCipher } from "../../../crypto/field-cipher";
import { openText, sealText } from "../../../crypto/sealed-text";
import {
  CHALLENGE_CONCEPT_LABEL_MAX,
  CHALLENGE_LEVEL_MAX,
  challenges,
} from "../../../schema/interaction/challenges";
import { assertUuid } from "../../_shared/ids";
import { assertLangTag } from "../../_shared/lang";
import { firstOrNull, requireRow } from "../../_shared/rows";
import { type AporiaTx, withLearnerScope } from "../../_shared/scope";
import { assertMaxLength } from "../../_shared/validation";
import { requireVisibleThread } from "../../_shared/visibility";
import type {
  ChallengeRepository,
  ChallengeStage,
  ChallengeSupport,
  ChallengeTrack,
  ChallengeTrackUpdate,
  NewChallengeTrack,
} from "../../ports/challenge-repository";

type ChallengeRow = typeof challenges.$inferSelect;

const CONCEPT_KEY_MAX = 200;
const SPEC_MAX = 12000;
const HISTORY_MAX = 12;
const STAGES: readonly ChallengeStage[] = ["solve", "transfer"];
const SUPPORTS: readonly ChallengeSupport[] = ["independent", "stepped"];

function stageOf(value: string): ChallengeStage {
  return STAGES.find((stage) => stage === value) ?? "solve";
}

function supportOf(value: string): ChallengeSupport {
  return SUPPORTS.find((support) => support === value) ?? "independent";
}

async function toTrack(row: ChallengeRow, cipher: FieldCipher): Promise<ChallengeTrack> {
  return {
    id: row.id,
    threadId: row.threadId,
    conceptKey: row.conceptKey,
    conceptLabel: row.conceptLabel,
    momentId: row.momentId,
    stage: stageOf(row.stage),
    level: row.level,
    support: supportOf(row.support),
    fsrsState: row.fsrsState,
    dueAt: row.dueAt,
    spec: row.specSealed === null ? null : await openText(cipher, row.learnerId, row.specSealed),
    lang: row.lang,
    previous:
      row.previousSealed === null
        ? null
        : await openText(cipher, row.learnerId, row.previousSealed),
    history: row.history,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function assertText(value: string, max: number, field: string): void {
  if (value.length === 0) throw new RangeError(`${field} must not be empty`);
  assertMaxLength(value, max, field);
}

function assertState(state: {
  readonly stage: string;
  readonly level: number;
  readonly support: string;
}): void {
  if (!STAGES.some((stage) => stage === state.stage))
    throw new RangeError("stage is not supported");
  if (!SUPPORTS.some((support) => support === state.support)) {
    throw new RangeError("support is not supported");
  }
  if (!Number.isInteger(state.level) || state.level < 1 || state.level > CHALLENGE_LEVEL_MAX) {
    throw new RangeError(`level must be an integer from 1 to ${String(CHALLENGE_LEVEL_MAX)}`);
  }
}

function assertNewTrack(track: NewChallengeTrack): void {
  assertUuid(track.threadId, "threadId");
  if (track.momentId !== null) assertUuid(track.momentId, "momentId");
  assertText(track.conceptKey, CONCEPT_KEY_MAX, "conceptKey");
  assertText(track.conceptLabel, CHALLENGE_CONCEPT_LABEL_MAX, "conceptLabel");
  assertState(track);
}

function assertUpdate(update: ChallengeTrackUpdate): void {
  assertState(update);
  if ((update.spec === null) !== (update.lang === null)) {
    throw new RangeError("spec and lang must be set together");
  }
  if (update.spec !== null) assertText(update.spec, SPEC_MAX, "spec");
  if (update.lang !== null) assertLangTag(update.lang);
  if (update.previous !== null) assertText(update.previous, SPEC_MAX, "previous");
  if (update.history.length > HISTORY_MAX) {
    throw new RangeError(`history must hold at most ${String(HISTORY_MAX)} entries`);
  }
}

async function findOwn(tx: AporiaTx, learnerId: string, id: string): Promise<ChallengeRow[]> {
  return tx
    .select()
    .from(challenges)
    .where(and(eq(challenges.id, id), eq(challenges.learnerId, learnerId)))
    .limit(1);
}

async function ensureTrack(
  db: AporiaDriverDb,
  cipher: FieldCipher,
  learnerId: string,
  track: NewChallengeTrack,
): Promise<ChallengeTrack> {
  assertNewTrack(track);
  return withLearnerScope(db, learnerId, async (tx) => {
    await requireVisibleThread(tx, track.threadId);
    const inserted = await tx
      .insert(challenges)
      .values({ ...track, learnerId })
      .onConflictDoNothing({ target: [challenges.learnerId, challenges.conceptKey] })
      .returning();
    const existing = async (): Promise<ChallengeRow[]> =>
      tx
        .select()
        .from(challenges)
        .where(
          and(eq(challenges.learnerId, learnerId), eq(challenges.conceptKey, track.conceptKey)),
        )
        .limit(1);
    const row = firstOrNull(inserted) ?? requireRow(await existing(), "challenge");
    return toTrack(row, cipher);
  });
}

async function updateTrack(
  db: AporiaDriverDb,
  cipher: FieldCipher,
  learnerId: string,
  input: { readonly id: string; readonly update: ChallengeTrackUpdate },
): Promise<ChallengeTrack> {
  const { id, update } = input;
  assertUuid(id, "challengeId");
  assertUpdate(update);
  const seal = async (text: string | null): Promise<string | null> =>
    text === null ? null : sealText(cipher, learnerId, text);
  const specSealed = await seal(update.spec);
  const previousSealed = await seal(update.previous);
  return withLearnerScope(db, learnerId, async (tx) => {
    const updated = await tx
      .update(challenges)
      .set({
        stage: update.stage,
        level: update.level,
        support: update.support,
        fsrsState: update.fsrsState,
        dueAt: update.dueAt,
        specSealed,
        previousSealed,
        lang: update.lang,
        history: [...update.history],
        updatedAt: sql`now()`,
      })
      .where(and(eq(challenges.id, id), eq(challenges.learnerId, learnerId)))
      .returning();
    return toTrack(requireRow(updated, "challenge"), cipher);
  });
}

function dueWhere(learnerId: string, now: Date) {
  return and(
    eq(challenges.learnerId, learnerId),
    isNotNull(challenges.specSealed),
    lte(challenges.dueAt, now),
  );
}

function readMethods(
  db: AporiaDriverDb,
  cipher: FieldCipher,
): Pick<ChallengeRepository, "get" | "list" | "nextDue" | "countDue" | "lastAttemptAt"> {
  return {
    get: async (learnerId, id) => {
      assertUuid(id, "challengeId");
      return withLearnerScope(db, learnerId, async (tx) => {
        const row = firstOrNull(await findOwn(tx, learnerId, id));
        return row === null ? null : toTrack(row, cipher);
      });
    },
    list: (learnerId) =>
      withLearnerScope(db, learnerId, async (tx) => {
        const rows = await tx
          .select()
          .from(challenges)
          .where(eq(challenges.learnerId, learnerId))
          .orderBy(asc(challenges.dueAt), asc(challenges.id));
        return Promise.all(rows.map((row) => toTrack(row, cipher)));
      }),
    nextDue: (learnerId, now) =>
      withLearnerScope(db, learnerId, async (tx) => {
        const rows = await tx
          .select()
          .from(challenges)
          .where(dueWhere(learnerId, now))
          .orderBy(asc(challenges.dueAt), asc(challenges.id))
          .limit(1);
        const row = firstOrNull(rows);
        return row === null ? null : toTrack(row, cipher);
      }),
    countDue: (learnerId, now) =>
      withLearnerScope(db, learnerId, async (tx) => {
        const rows = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(challenges)
          .where(dueWhere(learnerId, now));
        return requireRow(rows, "challenge count").count;
      }),
    lastAttemptAt: (learnerId) =>
      withLearnerScope(db, learnerId, async (tx) => {
        const rows = await tx
          .select({ at: sql<string | null>`max((${challenges.history} -> -1) ->> 'at')` })
          .from(challenges)
          .where(eq(challenges.learnerId, learnerId));
        const at = firstOrNull(rows)?.at ?? null;
        return at === null || Number.isNaN(Date.parse(at)) ? null : new Date(at);
      }),
  };
}

export function createDrizzleChallengeRepository(
  db: AporiaDriverDb,
  cipher: FieldCipher,
): ChallengeRepository {
  return {
    ensure: (learnerId, track) => ensureTrack(db, cipher, learnerId, track),
    update: (learnerId, id, update) => updateTrack(db, cipher, learnerId, { id, update }),
    ...readMethods(db, cipher),
  };
}
