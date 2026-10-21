import { ChallengeDraftSchema } from "@aporia/core/generated";
import { resolveKey, type AnswerKey } from "@aporia/tutor";

/** A reply has no criteria in its input; a key may index up to the most a challenge carries. */
export const MAX_CRITERIA = 4;

/** What a case oracle can say about the private answer key: a `check` written like the one in a challenge draft. */
export type OracleKey =
  | { readonly ok: true; readonly key: AnswerKey | null }
  | { readonly ok: false; readonly reason: string };

/**
 * The answer key a case's oracle holds, resolved the way the server resolves a draft's check: expressions evaluated by
 * the engine, never typed as numbers. No `check` in the oracle is a problem without a checkable result.
 */
export function oracleKey(
  oracle: Readonly<Record<string, unknown>> | undefined,
  lookForCount: number,
): OracleKey {
  if (oracle?.["check"] === undefined) return { ok: true, key: null };
  const check = ChallengeDraftSchema.shape.check.safeParse(oracle["check"]);
  if (!check.success) return { ok: false, reason: "oracle.check is not a draft check" };
  const resolved = resolveKey(check.data, Math.max(lookForCount, 1));
  return resolved.ok
    ? { ok: true, key: resolved.key }
    : { ok: false, reason: `oracle.check: ${resolved.reason}` };
}
