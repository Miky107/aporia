import { fillDescribe } from "../../a11y/template.js";
import { PRIMITIVES } from "../../catalog/index.js";
import type { Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import { recordsOf } from "../shared/records.js";
import type { Derived, PrimitiveDef, RenderCtx } from "../types.js";
import { drawAssembly, solve } from "./draw.js";
import { valueOf } from "./kinematics.js";
import { parseAssembly, type Assembly } from "./model.js";
import { posedBand } from "./pieces.js";

/** O(1) The step as a number: a literal, or an expression the params substitution left as a string. */
function withStep(a: Assembly, props: Props, ctx: RenderCtx): Assembly {
  const raw = props["step"];
  return typeof raw === "string" ? { ...a, step: Math.round(valueOf(raw, ctx, "step")) } : a;
}

const modelOf = (props: Props, ctx: RenderCtx): Assembly =>
  withStep(parseAssembly(props), props, ctx);

/** O(P*V + J + C log C + F) Shaded pieces posed by their joints, with flows and numbered callouts; RenderError when it cannot be drawn. */
export function renderAssembly(props: Props, ctx: RenderCtx): VNode[] {
  const a = modelOf(props, ctx);
  const prefix = `${ctx.clipId}-asm-${a.id}`;
  return [
    h(
      "g",
      { "data-key": a.id, "data-primitive": "assembly", "data-id": a.id },
      drawAssembly(a, ctx, prefix),
    ),
  ];
}

/** O(P*V + J) `pieces`, `taut` bands and `active` pieces for the current params; zeros when the assembly cannot be solved. Never throws. */
export function deriveAssembly(props: Props, ctx: RenderCtx): Derived {
  const pieces = recordsOf(props["pieces"]).length;
  try {
    const a = modelOf(props, ctx);
    const s = solve(a, ctx);
    const taut = a.pieces.filter((p) => p.shape === "band" && posedBand(p, s.pose).taut).length;
    const active = [...s.states.values()].filter((st) => st.active).length;
    return { pieces, taut, active };
  } catch {
    return { pieces, taut: 0, active: 0 };
  }
}

/** O(P+J) The contract's sentence over the piece and joint counts. Never throws. */
export const describeAssembly = (props: Props, derived: Derived, ctx: RenderCtx): string =>
  fillDescribe(
    PRIMITIVES.assembly.a11y.describe,
    { pieces: recordsOf(props["pieces"]), joints: recordsOf(props["joints"]), derived },
    ctx.lang,
  );

/** Phase 2: a structure that is its own frame. */
export const assembly: PrimitiveDef = {
  phase: 2,
  render: renderAssembly,
  derive: deriveAssembly,
  describe: describeAssembly,
};
