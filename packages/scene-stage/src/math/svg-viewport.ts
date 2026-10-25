import type { VNode } from "@aporia/scene-runtime/vdom";
import type { Matrix2 } from "../types.js";
import { multiply } from "../geometry/affine.js";
import { svgMatrix } from "../geometry/svg-matrix.js";
import { svgLength, type SvgViewport } from "./svg-shapes.js";
export interface SvgFrame {
  readonly matrix: Matrix2;
  readonly viewport: SvgViewport;
}
interface Box extends SvgViewport {
  readonly x: number;
  readonly y: number;
}
/** Preserve SVG's declared viewBox mapping, including letterboxing of referenced symbols. */
export function svgViewport(node: VNode, parent: SvgViewport): SvgFrame {
  const a = node.attrs,
    width = svgLength(a["width"], parent.width, parent.width),
    height = svgLength(a["height"], parent.height, parent.height),
    x = svgLength(a["x"], parent.width),
    y = svgLength(a["y"], parent.height);
  if (width < 0 || height < 0) throw new Error("negative SVG viewport");
  if (!a["viewBox"]) return { matrix: [1, 0, 0, 1, x, y], viewport: { width, height } };
  return fitted(node, { x, y, width, height });
}
function fitted(node: VNode, box: Box): SvgFrame {
  const [vx, vy, vw, vh] = viewBox(node),
    fit = String(node.attrs["preserveAspectRatio"] ?? "xMidYMid meet");
  if (!/^(?:none|x(?:Min|Mid|Max)Y(?:Min|Mid|Max)(?: (?:meet|slice))?)$/.test(fit))
    throw new Error("invalid SVG aspect ratio");
  const scale = fit.endsWith("slice")
      ? Math.max(box.width / vw, box.height / vh)
      : Math.min(box.width / vw, box.height / vh),
    sx = fit === "none" ? box.width / vw : scale,
    sy = fit === "none" ? box.height / vh : scale;
  return {
    matrix: [
      sx,
      0,
      0,
      sy,
      box.x - vx * sx + align(fit, "x", box.width - vw * sx),
      box.y - vy * sy + align(fit, "Y", box.height - vh * sy),
    ],
    viewport: { width: vw, height: vh },
  };
}
export function useFrame(
  node: VNode,
  source: VNode,
  parent: SvgViewport,
): { readonly node: VNode; readonly frame: SvgFrame } {
  const offset: Matrix2 = [
    1,
    0,
    0,
    1,
    svgLength(node.attrs["x"], parent.width),
    svgLength(node.attrs["y"], parent.height),
  ];
  if (source.tag !== "symbol" && source.tag !== "svg")
    return {
      node: source,
      frame: {
        matrix: offset,
        viewport: parent,
      },
    };
  const attrs = {
    ...source.attrs,
    ...Object.fromEntries(
      Object.entries(node.attrs).filter(([key]) => ["width", "height"].includes(key)),
    ),
  };
  const frame = svgViewport({ ...source, attrs }, parent);
  const sourceTransform = svgMatrix(String(source.attrs["transform"] ?? ""));
  return {
    node: {
      ...source,
      tag: "g",
      attrs: Object.fromEntries(
        Object.entries(source.attrs).filter(([key]) => key !== "transform"),
      ),
    },
    frame: { ...frame, matrix: multiply(offset, multiply(sourceTransform, frame.matrix)) },
  };
}
function align(mode: string, axis: string, gap: number): number {
  if (mode === "none" || mode.includes(`${axis}Min`)) return 0;
  return mode.includes(`${axis}Max`) ? gap : gap / 2;
}

function viewBox(node: VNode): readonly [number, number, number, number] {
  const v = String(node.attrs["viewBox"])
    .trim()
    .split(/[ ,\s]+/)
    .map(Number);
  if (v.length !== 4 || !v.every(Number.isFinite) || Number(v[2]) <= 0 || Number(v[3]) <= 0)
    throw new Error("invalid nested SVG viewBox");
  return v as [number, number, number, number];
}
