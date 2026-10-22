import { message } from "../../a11y/template.js";
import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { matrixOf } from "./values.js";

/** O(cells) Sentence from the catalog template: the dimensions and the value range. */
export function describeMatrixHeat(props: Props, derived: Derived, ctx: RenderCtx): string {
  const matrix = matrixOf(props, ctx);
  const scope = { rows: matrix.length, cols: matrix[0]?.length ?? 0, derived };
  return message("describe.matrix-heat", scope, ctx.locale);
}
