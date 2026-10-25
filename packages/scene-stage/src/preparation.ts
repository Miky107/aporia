import { importSvg } from "./assets/svg.js";
import { nativePrimitive } from "./primitive.js";
import type { VNode } from "@aporia/scene-runtime/vdom";
import type { CompiledStage, MathGraphic, StagePrepared, StageDrawing } from "./types.js";
export type Typesetter = (tex: string, parts?: Readonly<Record<string, string>>) => MathGraphic;
export type PrimitiveAdapter = (
  primitive: Readonly<Record<string, unknown>>,
  width: number,
  height: number,
) => Promise<VNode | StageDrawing>;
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
  adapt: PrimitiveAdapter = nativePrimitive,
  assets: Readonly<Record<string, string>> = {},
): Promise<StagePrepared> {
  const math: Record<string, MathGraphic> = {},
    primitives: Record<string, VNode> = {};
  const graphics: Record<string, MathGraphic> = {};
  const drawings: Record<string, StageDrawing> = {};
  for (const node of stage.order) {
    prepareImage(node, assets, graphics);
    if (node.kind === "math" || node.kind === "matrix") {
      math[node.id] = prepareMath(node, typeset);
    }
    if (node.kind === "primitive" && node.primitive) {
      const graphic = await adapt(node.primitive, Number(node.width), Number(node.height));
      if ("render" in graphic) drawings[node.id] = graphic;
      else primitives[node.id] = graphic;
    }
  }
  return { math, primitives, graphics, drawings };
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

function prepareImage(
  node: CompiledStage["order"][number],
  assets: Readonly<Record<string, string>>,
  graphics: Record<string, MathGraphic>,
): void {
  if (node.kind !== "svg" && node.kind !== "image") return;
  const source = assets[node.asset ?? ""];
  if (!source) throw new Error("missing image resource");
  if (node.kind !== "svg") return;
  if (!source.startsWith("data:image/svg+xml;base64,")) throw new Error("missing SVG resource");
  const graphic = importSvg(
    new TextDecoder().decode(Uint8Array.from(atob(source.slice(26)), (c) => c.charCodeAt(0))),
  );
  if (node.assetParts?.some((id) => !graphic.parts.includes(id)))
    throw new Error("unknown declared SVG part");
  graphics[node.id] = graphic;
}
