import type { MathGraphic, Matrix2 } from "../types.js";
import { multiply, poseMatrix } from "../geometry/affine.js";

/** Part motion is expressed in scene pixels around geometric ink, independent of SVG glyph units. */
export function partTransform(
  part: string,
  props: Readonly<Record<string, unknown>>,
  graphic: MathGraphic,
  size: number,
): Matrix2 {
  const box = graphic.partBounds[part],
    x = box ? (box.x + box.width / 2) * size : 0,
    y = box ? (box.y + box.height / 2) * size : 0,
    growth = Number(props["growth"] ?? 1);
  return multiply(
    [1, 0, 0, 1, x, y],
    multiply(
      poseMatrix({
        ...props,
        scaleX: Number(props["scaleX"] ?? 1) * growth,
        scaleY: Number(props["scaleY"] ?? 1) * growth,
      }),
      [1, 0, 0, 1, -x, -y],
    ),
  );
}
