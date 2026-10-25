import type { StageNode } from "../schema.js";
import type { CompiledStage, Point } from "../types.js";
import { parsePath, type Subpath } from "./paths.js";

export type Values = Readonly<Record<string, number>>;
export type Props = Readonly<Record<string, unknown>>;
const point = (x: number, y: number): Point => ({ x, y });
export function numberOf(
  stage: CompiledStage,
  raw: unknown,
  params: Values,
  locals: Values = {},
): number {
  const value = typeof raw === "string" ? stage.evaluate(raw, params, locals) : Number(raw);
  if (!Number.isFinite(value)) throw new Error("non-finite stage geometry");
  return value;
}
export function geometry(
  stage: CompiledStage,
  node: StageNode,
  props: Props,
  params: Values,
): Subpath[] {
  if (node.kind === "path" && node.d)
    return parsePath(node.d, Math.max(4, Math.min(128, node.resolution)));
  if (node.kind === "circle" || node.kind === "ellipse")
    return [ellipse(props, node.kind === "circle")];
  if (["line", "arrow"].includes(node.kind))
    return [
      {
        closed: false,
        points: [point(0, 0), point(Number(props["width"]), Number(props["height"]))],
      },
    ];
  if (node.kind === "rect") {
    const w = Number(props["width"]),
      h = Number(props["height"]);
    return [{ closed: true, points: [point(0, 0), point(w, 0), point(w, h), point(0, h)] }];
  }
  if (node.kind === "plot" || node.kind === "area") return plot(stage, node, params);
  if (node.points)
    return [
      {
        points: node.points.map((p) =>
          point(numberOf(stage, p[0], params), numberOf(stage, p[1], params)),
        ),
        closed: node.kind === "polygon",
      },
    ];
  return [];
}
function ellipse(props: Props, circle: boolean): Subpath {
  const rx = Number(props["radius"]),
    ry = circle ? rx : Number(props["height"]) / 2;
  return {
    closed: true,
    points: Array.from({ length: 96 }, (_, i) =>
      point(rx * Math.cos((i * Math.PI) / 48), ry * Math.sin((i * Math.PI) / 48)),
    ),
  };
}
function plot(stage: CompiledStage, node: StageNode, params: Values): Subpath[] {
  const result: { points: Point[]; closed: boolean }[] = [];
  let current: Point[] = [];
  const flush = (): void => {
    if (current.length) result.push({ points: current, closed: node.kind === "area" });
    current = [];
  };
  for (let i = 0; i <= node.resolution; i++) {
    const t = node.domain[0] + ((node.domain[1] - node.domain[0]) * i) / node.resolution;
    try {
      const locals = { x: t, t },
        x = stage.evaluate(node.map?.[0] ?? "x", params, locals);
      const y = stage.evaluate(node.map?.[1] ?? node.expr ?? "0", params, locals);
      if (discontinuous(current, y, node)) flush();
      current.push(plotPoint(node, x, y));
    } catch {
      flush();
    }
  }
  flush();
  if (node.kind === "area")
    return result.map((p) => ({
      closed: true,
      points: [point(p.points[0]?.x ?? 0, 0), ...p.points, point(p.points.at(-1)?.x ?? 0, 0)],
    }));
  return result;
}
function discontinuous(current: readonly Point[], y: number, node: StageNode): boolean {
  const last = current.at(-1);
  return last !== undefined && Math.abs(y + last.y) > 10 * (node.range[1] - node.range[0]);
}
export function vectorField(stage: CompiledStage, node: StageNode, params: Values): Subpath[] {
  const result: Subpath[] = [];
  for (let i = 0; i < node.columns; i++)
    for (let j = 0; j < node.rows; j++) {
      const x =
        node.domain[0] + ((node.domain[1] - node.domain[0]) * i) / Math.max(1, node.columns - 1);
      const y = node.range[0] + ((node.range[1] - node.range[0]) * j) / Math.max(1, node.rows - 1);
      const dx = stage.evaluate(node.map?.[0] ?? "-y", params, { x, y }),
        dy = stage.evaluate(node.map?.[1] ?? "x", params, { x, y });
      result.push({
        closed: false,
        points: [
          point(x, node.coordinates ? y : -y),
          point(x + dx, node.coordinates ? y + dy : -y - dy),
        ],
      });
    }
  return result;
}

function plotPoint(node: StageNode, x: number, y: number): Point {
  return point(x, node.coordinates ? y : -y);
}
