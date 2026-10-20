// Tiny constructor so guards read as declarations: id + pure check.
import type { Guard, GuardContext, GuardId, GuardResult } from "./types.js";

export const defineGuard = <I, O = I>(id: GuardId, check: (input: I, ctx: GuardContext) => GuardResult<O>): Guard<I, O> => ({ id, check });

/** Lifts a guard over a part of a bigger input (e.g. the text of a turn) without changing its id. */
export function lift<Outer, Inner>(
  g: Guard<Inner, Inner>,
  get: (outer: Outer) => Inner,
  set: (outer: Outer, inner: Inner) => Outer,
): Guard<Outer, Outer> {
  return {
    id: g.id,
    check(outer, ctx) {
      const r = g.check(get(outer), ctx);
      return { ...r, value: set(outer, r.value) };
    },
  };
}
