import { loadAllRenderers, renderScene } from "@aporia/scene-runtime";
import type { VNode } from "@aporia/scene-runtime/vdom";
import { typesetMath } from "./math/index.js";
import type { CompiledStage, StagePrepared } from "./types.js";

function matrixMath(
  values: readonly (readonly (string | number)[])[],
): ReturnType<typeof typesetMath> {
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
  return typesetMath(`\\begin{bmatrix}${rows.join(" \\\\ ")}\\end{bmatrix}`, parts);
}
export async function prepareStage(stage: CompiledStage): Promise<StagePrepared> {
  const math: Record<string, ReturnType<typeof typesetMath>> = {},
    primitives: Record<string, VNode> = {};
  for (const node of stage.order) {
    if (node.kind === "math") math[node.id] = typesetMath(node.tex ?? "", node.parts);
    if (node.kind === "matrix") math[node.id] = matrixMath(node.values ?? []);
    if (node.kind === "primitive" && node.primitive) {
      await loadAllRenderers();
      const scene = {
        version: "2",
        model: { kind: "custom", checks: [{ invariant: "1 == 1" }] },
        primitives: [node.primitive],
      };
      primitives[node.id] = renderScene(scene, {
        width: Number(node.width),
        height: Number(node.height),
      }).tree;
    }
  }
  return { math, primitives };
}
