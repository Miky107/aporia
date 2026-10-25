import { projectedPoint } from "./projected.js";
import type { StageNode } from "../schema.js";
import type { Bounds, CompiledStage, Matrix2, StageContext } from "../types.js";
import type { Subpath } from "../geometry/paths.js";
import type { NodePose } from "./properties.js";
import type { LayoutModel } from "./layout-model.js";
import {
  bounds,
  corners,
  IDENTITY,
  inverse,
  multiply,
  poseMatrix,
  transform,
  growthMatrix,
} from "../geometry/affine.js";
import { anchor } from "./local.js";
import { relation } from "./relations.js";
import { resolveGraphicBounds } from "./graphic.js";

interface Input {
  stage: CompiledStage;
  context: StageContext;
  props: ReadonlyMap<string, NodePose>;
  paths: ReadonlyMap<string, readonly Subpath[]>;
  own: ReadonlyMap<string, Bounds>;
  layout: LayoutModel;
}
export interface World {
  matrix(id: string): Matrix2;
  measure(id: string): Bounds;
  paths(id: string): readonly Subpath[];
}
export function createWorld(r: Input): World {
  const matrices = new Map<string, Matrix2>(),
    boxes = new Map<string, Bounds>(),
    visiting = new Set<string>();
  const matrix = (id: string): Matrix2 => {
    const old = matrices.get(id);
    if (old) return old;
    if (visiting.has(`matrix:${id}`)) throw new Error("cyclic stage placement");
    visiting.add(`matrix:${id}`);
    const node = r.stage.byId.get(id),
      p = r.props.get(id) ?? {};
    if (!node) throw new Error(`unknown stage node: ${id}`);
    const parent = node.parent ?? node.coordinates;
    if (node.project) {
      const m = projectedMatrix(r, node);
      matrices.set(id, m);
      visiting.delete(`matrix:${id}`);
      return m;
    }
    let world = multiply(parent ? matrix(parent) : IDENTITY, localMatrix(r, id));
    world = multiply(
      world,
      growthMatrix(r.layout.intrinsic(id), Number(p["growth"] ?? 1), node.growthOrigin),
    );
    if (node.place)
      world = placed(world, r.layout.intrinsic(id), measure(node.place.target), node.place);
    matrices.set(id, world);
    visiting.delete(`matrix:${id}`);
    return world;
  };
  const paths = (id: string): readonly Subpath[] => {
    const node = r.stage.byId.get(id);
    if (node?.source && ["outline", "underline", "brace"].includes(node.kind))
      return relation(node, measure(node.source), matrix(id));
    return connectedPaths(r, { matrix, measure }, id);
  };
  const measure = (id: string): Bounds => {
    const old = boxes.get(id);
    if (old) return old;
    if (visiting.has(id)) throw new Error("cyclic stage bounds dependency");
    visiting.add(id);
    const b = measuredBounds(r, { matrix, measure, paths }, id);
    boxes.set(id, b);
    visiting.delete(id);
    return b;
  };
  return { matrix, measure, paths };
}
function measuredBounds(r: Input, world: World, id: string): Bounds {
  if (id.includes(".")) return measuredPart(r, world, id);
  const node = r.stage.byId.get(id),
    m = world.matrix(id),
    geometry = world.paths(id);
  const graphic =
    node && resolveGraphicBounds(node, r.props.get(id) ?? {}, r.context, { matrix: m });
  if (graphic) return graphic;
  const pts =
    node?.kind === "group"
      ? (r.stage.children.get(id) ?? []).flatMap((n) => corners(world.measure(n.id)))
      : (geometry.length
          ? geometry.flatMap((p) => p.points)
          : corners(r.own.get(id) as Bounds)
        ).map((p) => transform(m, p));
  return bounds(pts);
}
function measuredPart(r: Input, world: World, id: string): Bounds {
  const [root = "", part = ""] = id.split("."),
    node = r.stage.byId.get(root),
    local =
      node &&
      resolveGraphicBounds(node, r.props.get(root) ?? {}, r.context, {
        part,
        matrix: world.matrix(root),
      });
  if (!local) throw new Error(`unprepared stage part: ${id}`);
  return local;
}
function connectedPaths(
  r: Input,
  world: Pick<World, "matrix" | "measure">,
  id: string,
): readonly Subpath[] {
  const node = r.stage.byId.get(id),
    inv = inverse(world.matrix(id));
  if (!node?.from || !node.to || !inv) return r.paths.get(id) ?? [];
  return [
    {
      closed: false,
      points: [
        transform(inv, anchor(world.measure(node.from.target), node.from.at)),
        transform(inv, anchor(world.measure(node.to.target), node.to.at)),
      ],
    },
  ];
}
function placed(
  m: Matrix2,
  own: Bounds,
  target: Bounds,
  place: { side: string; gap: number },
): Matrix2 {
  const b = bounds(corners(own).map((p) => transform(m, p)));
  const x =
    place.side === "left"
      ? target.x - place.gap - b.width
      : place.side === "right"
        ? target.x + target.width + place.gap
        : target.x;
  const y =
    place.side === "top"
      ? target.y - place.gap - b.height
      : place.side === "bottom"
        ? target.y + target.height + place.gap
        : target.y;
  return [m[0], m[1], m[2], m[3], m[4] + x - b.x, m[5] + y - b.y];
}

function localMatrix(r: Input, id: string): Matrix2 {
  const node = r.stage.byId.get(id),
    p = r.props.get(id) ?? {},
    offset = r.layout.offset(id);
  const pose = poseMatrix({ ...p, x: Number(p["x"]) + offset.x, y: Number(p["y"]) + offset.y });
  const axis = r.stage.byId.get(node?.coordinates ?? ""),
    a = r.props.get(node?.coordinates ?? "");
  if (!axis || !a) return pose;
  const sx = Number(a["width"]) / (axis.domain[1] - axis.domain[0]);
  const sy = Number(a["height"]) / (axis.range[1] - axis.range[0]);
  const coordinates: Matrix2 = [sx, 0, 0, -sy, -axis.domain[0] * sx, axis.range[1] * sy];
  if (node && screenUnits(node)) {
    const p = transform(coordinates, { x: pose[4], y: pose[5] });
    return [pose[0], pose[1], pose[2], pose[3], p.x, p.y];
  }
  return multiply(coordinates, pose);
}

function projectedMatrix(r: Input, node: StageNode): Matrix2 {
  const project = node.project;
  if (!project) return IDENTITY;
  const p = projectedPoint(r.stage, node, r.context);
  return p
    ? multiply(
        [1, 0, 0, 1, p.x + project.offset[0], p.y + project.offset[1]],
        multiply(
          poseMatrix(r.props.get(node.id) ?? {}),
          growthMatrix(
            r.layout.intrinsic(node.id),
            Number(r.props.get(node.id)?.["growth"] ?? 1),
            node.growthOrigin,
          ),
        ),
      )
    : [0, 0, 0, 0, 0, 0];
}

function screenUnits(node: StageNode): boolean {
  return (
    node.units === "screen" ||
    (node.units !== "world" && ["text", "math", "matrix", "number"].includes(node.kind))
  );
}
