import type {
  AttemptRecord,
  ChallengeCheck,
  ChallengeFrame,
  ChallengeKind,
  ChallengeSpec,
  ChallengeSupport,
  ChallengeVerifier,
} from "../../domain/challenge/challenge-track.js";
import type { RetentionOutcome } from "../../domain/retention/grading.js";

const KINDS: readonly ChallengeKind[] = ["solve", "transfer", "justify"];
const FRAMES: readonly ChallengeFrame[] = [
  "problem",
  "design_constraint",
  "test_design",
  "fault_diagnosis",
];
const SUPPORTS: readonly ChallengeSupport[] = ["independent", "stepped"];
const OUTCOMES: readonly RetentionOutcome[] = ["none", "partial", "full", "unclear"];
const VERIFIERS: readonly ChallengeVerifier[] = ["engine", "rubric"];

type Fields = Record<string, unknown>;

const isFields = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const oneOf = <T extends string>(values: readonly T[], value: unknown): T | undefined =>
  values.find((candidate) => candidate === value);
const text = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;
const integer = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isInteger(value) ? value : undefined;

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function answerOf(value: unknown): ChallengeSpec["answer"] | undefined {
  if (value === null) return null;
  if (!isFields(value) || typeof value.value !== "number" || !Number.isFinite(value.value))
    return undefined;
  const expr = text(value.expr);
  if (expr === undefined) return undefined;
  return { expr, value: value.value, unit: text(value.unit) ?? null };
}

const numbers = (value: unknown): number[] | undefined =>
  Array.isArray(value) && value.every((item) => typeof item === "number" && Number.isFinite(item))
    ? (value as number[])
    : undefined;
const indexes = (value: unknown): number[] | undefined =>
  Array.isArray(value) && value.every((item) => Number.isInteger(item) && (item as number) >= 0)
    ? (value as number[])
    : undefined;
const strings = (value: unknown): string[] | undefined =>
  Array.isArray(value) && value.every((item) => typeof item === "string") ? value : undefined;

function numberedCheck(value: Fields, criteria: number[]): ChallengeCheck | undefined {
  const values = numbers(value.values);
  const kind = oneOf(["numeric", "vector"] as const, value.kind);
  const tolerance =
    typeof value.tolerance === "number" && Number.isFinite(value.tolerance)
      ? value.tolerance
      : undefined;
  return kind === undefined || values === undefined || tolerance === undefined
    ? undefined
    : { kind, values, tolerance, criteria };
}

function exactCheck(value: Fields, criteria: number[]): ChallengeCheck | undefined {
  const accept = strings(value.accept);
  return accept === undefined ? undefined : { kind: "exact", accept, criteria };
}

/** The answer key as stored; undefined when it is present but unreadable. */
function checkOf(value: unknown): ChallengeCheck | null | undefined {
  if (value === null) return null;
  if (!isFields(value)) return undefined;
  const criteria = indexes(value.criteria);
  if (criteria === undefined) return undefined;
  return value.kind === "exact" ? exactCheck(value, criteria) : numberedCheck(value, criteria);
}

/** A problem stored before the answer key existed keeps checking its engine answer: that number is the key. */
function legacyKey(answer: ChallengeSpec["answer"]): ChallengeCheck | null {
  return answer === null
    ? null
    : { kind: "numeric", values: [answer.value], tolerance: 0, criteria: [] };
}

function storedCheck(
  value: Fields,
  answer: ChallengeSpec["answer"] | undefined,
): ChallengeCheck | null | undefined {
  if (answer === undefined) return undefined;
  return value.check === undefined ? legacyKey(answer) : checkOf(value.check);
}

/** The current problem as stored. An unreadable spec reads as none, so the track is prepared again. */
export function specFromJson(raw: string | null): ChallengeSpec | null {
  if (raw === null) return null;
  const value = parseJson(raw);
  if (!isFields(value)) return null;
  const answer = answerOf(value.answer ?? null);
  const spec = {
    kind: oneOf(KINDS, value.kind),
    frame: oneOf(FRAMES, value.frame),
    level: integer(value.level),
    support: oneOf(SUPPORTS, value.support),
    problem: text(value.problem),
    lookFor: Array.isArray(value.lookFor)
      ? value.lookFor.filter((item) => typeof item === "string")
      : undefined,
    answer,
    check: storedCheck(value, answer),
    setting: text(value.setting),
    itemHash: text(value.itemHash),
  };
  const complete = Object.values(spec).every((field) => field !== undefined);
  return complete ? (spec as ChallengeSpec) : null;
}

export function previousFromJson(raw: string | null): string[] {
  if (raw === null) return [];
  const value = parseJson(raw);
  return Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
}

function recordFrom(value: unknown): AttemptRecord | null {
  if (!isFields(value)) return null;
  const record = {
    at: text(value.at),
    kind: oneOf(KINDS, value.kind),
    outcome: oneOf(OUTCOMES, value.outcome),
    helpLevel: integer(value.helpLevel),
    verifier: oneOf(VERIFIERS, value.verifier),
    level: integer(value.level),
    support: oneOf(SUPPORTS, value.support),
    itemHash: text(value.itemHash),
  };
  return Object.values(record).every((field) => field !== undefined)
    ? (record as AttemptRecord)
    : null;
}

/** Attempt records as stored; an unreadable entry is skipped. */
export function historyFrom(rows: readonly Record<string, unknown>[]): AttemptRecord[] {
  return rows.flatMap((row) => {
    const record = recordFrom(row);
    return record === null ? [] : [record];
  });
}

export function historyRows(history: readonly AttemptRecord[]): Record<string, unknown>[] {
  return history.map((record) => ({ ...record }));
}
