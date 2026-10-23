import { createHash } from "node:crypto";
import { z } from "zod";
import type { FigureVersion } from "../domain/types.js";
import { ToolFailure } from "./context.js";

/** Stable JSON ordering lets the same normalized draft retain its review. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => [k, canonical(v)]),
    );
  return value;
}

export const draftHash = (spec: unknown, locale: string): string =>
  createHash("sha256")
    .update(JSON.stringify(canonical({ spec, locale })))
    .digest("hex");

export const reviewInput = z.object({
  draftHash: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .describe(
      "Exact normalized draft and locale fingerprint returned by preview, or calculated for an actual browser inspection.",
    ),
  inference: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .describe("What relation the inspected marks let the reader infer; not an aesthetic approval."),
  evidence: z
    .array(z.string().trim().min(1).max(300))
    .min(1)
    .max(12)
    .describe(
      "Configurations and interactions actually inspected, including their outcome. These are reviewer reports, not automatic verification.",
    ),
  limitations: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .optional()
    .describe("Uninspected states or host capabilities; never claim they passed."),
});
export type FigureReview = z.infer<typeof reviewInput> & { readonly at: string };

/** A review is attached only to its exact draft; changing locale invalidates it too. */
export function reviewedVersion(
  version: FigureVersion,
  locale: string,
  review: z.infer<typeof reviewInput> | undefined,
  at: string,
): FigureVersion {
  const hash = draftHash(version.spec, locale);
  if (review !== undefined) {
    if (review.draftHash !== hash)
      throw new ToolFailure(
        "review belongs to a different draft or locale; inspect the final draft before attaching it",
      );
    return { ...version, review: { ...review, at } };
  }
  if (version.review === undefined || version.review.draftHash === hash) return version;
  const unreviewed = { ...version };
  delete unreviewed.review;
  return unreviewed;
}

/** Report only reviews valid for the source and locale currently being edited. */
export function reviewMetadata(version: FigureVersion, locale: string): Record<string, unknown> {
  const hash = draftHash(version.spec, locale);
  return {
    draftHash: hash,
    ...(version.review?.draftHash === hash ? { review: version.review } : {}),
  };
}
