import type { ClaimSpec } from "../../spec-extensions.js";
import type { Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";

const MODEL_PREFIX = "model.";

/** O(1) A list given inline, as a `model.<key>` reference, or (when the prop is absent) read from `model.data[key]`. */
export function listOf(props: Props, key: string, ctx: RenderCtx): readonly unknown[] {
  const raw = props[key];
  if (Array.isArray(raw)) return raw as unknown[];
  const dataKey = typeof raw === "string" ? raw.replace(MODEL_PREFIX, "") : raw === undefined ? key : undefined;
  const found = dataKey === undefined ? undefined : ctx.data[dataKey];
  return Array.isArray(found) ? (found as unknown[]) : [];
}

/** O(1) The declared claim with this id, if any. */
export const claimById = (id: unknown, ctx: RenderCtx): ClaimSpec | undefined =>
  typeof id === "string" ? ctx.ext.claims.find((c) => c.id === id) : undefined;
