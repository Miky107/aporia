import type { SceneSpec } from "../session/contracts";
import { applySpecPatch } from "./scene/specPatch";
import type { JsonPatchOp } from "./scene/specPatch";

/** Ops of one moment.patch event. */
export type PatchOps = readonly JsonPatchOp[];

/** Per-moment ordering state: last patchSeq applied and the out-of-order ones waiting for a gap to close. */
export interface PatchCursor {
  readonly applied: number;
  readonly buffered: Readonly<Record<number, PatchOps>>;
}

export const INITIAL_CURSOR: PatchCursor = { applied: -1, buffered: {} };

export interface PatchOutcome {
  readonly spec: SceneSpec;
  readonly cursor: PatchCursor;
}

/**
 * An invalid patch is skipped (its seq still counts), so the panel keeps the last valid spec
 * (ADR-028) and later patches are not blocked.
 */
function applyOrSkip(spec: SceneSpec, ops: PatchOps): SceneSpec {
  try {
    return applySpecPatch(spec, ops) as SceneSpec;
  } catch {
    return spec;
  }
}

function drain(spec: SceneSpec, cursor: PatchCursor): PatchOutcome {
  const next = cursor.applied + 1;
  const ops = cursor.buffered[next];
  if (ops === undefined) {
    return { spec, cursor };
  }
  const buffered = Object.fromEntries(
    Object.entries(cursor.buffered).filter(([seq]) => Number(seq) !== next),
  );
  return drain(applyOrSkip(spec, ops), { applied: next, buffered });
}

/**
 * The final patch closes the stream: no gap can close after it, so what is still buffered is applied in seq order
 * (a stream that numbers from 1, not 0, would otherwise never leave the buffer).
 */
function flush(spec: SceneSpec, cursor: PatchCursor): PatchOutcome {
  const seqs = Object.keys(cursor.buffered)
    .map(Number)
    .sort((a, b) => a - b);
  const flushed = seqs.reduce((next, seq) => applyOrSkip(next, cursor.buffered[seq] ?? []), spec);
  return { spec: flushed, cursor: { applied: Math.max(cursor.applied, ...seqs), buffered: {} } };
}

/**
 * Feeds one moment.patch into the moment's sequence. Duplicates and stale seqs are dropped,
 * gaps are buffered until the missing seq arrives (asyncapi: "the runtime buffers gaps") or the final patch ends them.
 */
export function receivePatch(
  spec: SceneSpec,
  cursor: PatchCursor,
  {
    patchSeq,
    ops,
    final = false,
  }: { readonly patchSeq: number; readonly ops: PatchOps; readonly final?: boolean | undefined },
): PatchOutcome {
  if (patchSeq <= cursor.applied || Object.hasOwn(cursor.buffered, patchSeq)) {
    return { spec, cursor };
  }
  const drained = drain(spec, { ...cursor, buffered: { ...cursor.buffered, [patchSeq]: ops } });
  return final ? flush(drained.spec, drained.cursor) : drained;
}
