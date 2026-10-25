import type { VNode } from "@aporia/scene-runtime/vdom";
import type { CompiledStage, MathGraphic, StagePrepared } from "./types.js";
export type Typesetter = (tex: string, parts?: Readonly<Record<string, string>>) => MathGraphic;
export type PrimitiveAdapter = (
  primitive: Readonly<Record<string, unknown>>,
  width: number,
  height: number,
) => Promise<VNode>;
function matrixMath(
  values: readonly (readonly (string | number)[])[],
  typeset: Typesetter,
): MathGraphic {
  const parts: Record<string, string> = {};
  const rows = values.map((row, i) =>
    row
      .map((v, j) => {
        const id = `cell_${String(i)}_${String(j)}`;
        parts[id] = String(v);
        return `{{${id}}}`;
      })
      .join(" & "),
  );
  return typeset(`\\begin{bmatrix}${rows.join(" \\\\ ")}\\end{bmatrix}`, parts);
}
/** Preparation is shared; hosts supply their packaged typesetter and existing SVG adapters. */
export async function prepareWith(
  stage: CompiledStage,
  typeset?: Typesetter,
  adapt?: PrimitiveAdapter,
): Promise<StagePrepared> {
  const math: Record<string, MathGraphic> = {},
    primitives: Record<string, VNode> = {};
  for (const node of stage.order) {
    if (node.kind === "math" || node.kind === "matrix") {
      math[node.id] = prepareMath(node, typeset);
    }
    if (node.kind === "primitive" && node.primitive) {
      if (!adapt) throw new Error("native primitive requires an SVG adapter");
      primitives[node.id] = await adapt(node.primitive, Number(node.width), Number(node.height));
    }
  }
  return { math, primitives };
}

function prepareMath(
  node: CompiledStage["order"][number],
  typeset: Typesetter | undefined,
): MathGraphic {
  if (!typeset) throw new Error("mathematics requires the packaged math library");
  return node.kind === "math"
    ? typeset(node.tex ?? "", node.parts)
    : matrixMath(node.values ?? [], typeset);
}
