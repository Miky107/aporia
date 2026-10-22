import type { Space3dProps } from "@aporia/core/generated";
import {
  Group,
  Line,
  LineSegments,
  Matrix4,
  Mesh,
  Points,
  Vector3,
  type BufferGeometry,
  type Object3D,
} from "three";
import type { Scope } from "../api.js";
import { buildContent } from "../geometry/build.js";
import { LIGHT_THEME, svgPaint } from "../materials/resolve.js";
import { createKit } from "../render/materials.js";
import { resolveSpec } from "../scene/resolve.js";
import { localMatrix } from "../scene/transform.js";
import type { GeometryOf, OwnNode, ResolvedNode } from "../scene/types.js";
import { depthOf, hull, project, round, type P2 } from "./iso-math.js";

/** Radius in SVG units of a point of a point cloud. */
const POINT_RADIUS = 1.6;
const LABEL_SIZE = 12;

/** One drawable of the iso view: its painter's depth (larger is nearer), the screen points it covers, its markup. */
export interface IsoItem {
  readonly depth: number;
  readonly points: readonly P2[];
  readonly svg: string;
}

const XML_ESCAPE: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** O(text) Escapes the characters that cannot appear raw in SVG text or attributes. */
const escapeXml = (text: string): string => text.replace(/[&<>"']/g, (c) => XML_ESCAPE[c] ?? c);

/** O(n) Screen points as an SVG `points` attribute. */
const pointList = (points: readonly P2[]): string =>
  points.map((p) => `${round(p.x)},${round(p.y)}`).join(" ");

/** O(n) World-space positions of a geometry's vertices, after `matrix`. */
function worldPoints(geometry: BufferGeometry, matrix: Matrix4): Vector3[] {
  const attribute = geometry.attributes["position"];
  if (attribute === undefined) return [];
  return Array.from({ length: attribute.count }, (_, i) =>
    new Vector3().fromBufferAttribute(attribute, i).applyMatrix4(matrix),
  );
}

/** O(n) Mean painter's depth of a set of world points. */
const meanDepth = (points: readonly Vector3[]): number =>
  points.reduce((sum, p) => sum + depthOf(p), 0) / Math.max(points.length, 1);

/** O(n) Screen points of world points. */
const screen = (points: readonly Vector3[]): P2[] => points.map((p) => project(p));

/** O(n log n) A solid as the hull of its projected vertices: a flat silhouette filled with the material's paint. */
function meshItems(mesh: Mesh, paint: string, opacity: number): IsoItem[] {
  const world = worldPoints(mesh.geometry, mesh.matrixWorld);
  const outline = hull(screen(world));
  if (outline.length < 3) return [];
  const svg = `<polygon points="${pointList(outline)}" style="fill:${paint};fill-opacity:${round(opacity)}"/>`;
  return [{ depth: meanDepth(world), points: outline, svg }];
}

/** O(n) One polyline per run of a line: the whole path for `Line`, each pair of vertices for `LineSegments`. */
function lineItems(line: Line, paint: string, opacity: number): IsoItem[] {
  const world = worldPoints(line.geometry, line.matrixWorld);
  const runs =
    line instanceof LineSegments
      ? Array.from({ length: Math.floor(world.length / 2) }, (_, i) =>
          world.slice(2 * i, 2 * i + 2),
        )
      : [world];
  return runs.map((run) => {
    const outline = screen(run);
    const style = `fill:none;stroke:${paint};stroke-opacity:${round(opacity)}`;
    return {
      depth: meanDepth(run),
      points: outline,
      svg: `<polyline points="${pointList(outline)}" style="${style}"/>`,
    };
  });
}

/** O(n) One small circle per point of a point cloud. */
function pointItems(cloud: Points, paint: string): IsoItem[] {
  return worldPoints(cloud.geometry, cloud.matrixWorld).map((p) => {
    const at = project(p);
    return {
      depth: depthOf(p),
      points: [at],
      svg: `<circle cx="${round(at.x)}" cy="${round(at.y)}" r="${String(POINT_RADIUS)}" style="fill:${paint}"/>`,
    };
  });
}

/** O(1) A label is drawn as text at its anchor, since the iso view has no sprites. */
function labelItem(text: string, world: Matrix4, paint: string): IsoItem {
  const anchor = new Vector3().applyMatrix4(world);
  const at = project(anchor);
  const svg = `<text x="${round(at.x)}" y="${round(at.y)}" text-anchor="middle" font-size="${String(LABEL_SIZE)}" style="fill:${paint}">${escapeXml(text)}</text>`;
  return { depth: depthOf(anchor), points: [at], svg };
}

/** O(1) The text of a label node, or undefined for every other shape. */
const labelText = (node: OwnNode): string | undefined =>
  node.shape === "label" ? (node.geometry as GeometryOf<"label">).text : undefined;

/** O(1) Type guards for the three node kinds the iso view draws; `instanceof` alone narrows to `any`-typed generics. */
const isLine = (object: Object3D): object is Line => object instanceof Line;
const isPoints = (object: Object3D): object is Points => object instanceof Points;
const isMesh = (object: Object3D): object is Mesh => object instanceof Mesh;

/** The drawables of one object's own geometry, already in world space. Children are handled by the caller. */
function itemsOfObject(object: Object3D, paint: string, opacity: number): IsoItem[] {
  if (isLine(object)) return lineItems(object, paint, opacity);
  if (isPoints(object)) return pointItems(object, paint);
  if (isMesh(object)) return meshItems(object, paint, opacity);
  return [];
}

/** O(generated vertices) Every drawable of one object, placed by `world` (its parents already applied). */
function contentItems(node: OwnNode, world: Matrix4): IsoItem[] {
  const paint = svgPaint(node.look.material, LIGHT_THEME);
  const text = labelText(node);
  if (text !== undefined) return [labelItem(text, world, paint)];
  const kit = createKit(node.look.material, LIGHT_THEME, node.look.opacity);
  const holder = new Group();
  holder.matrixAutoUpdate = false;
  holder.matrix.copy(world);
  holder.add(buildContent(node.shape, node.geometry, kit));
  holder.updateMatrixWorld(true);
  const items: IsoItem[] = [];
  holder.traverse((object) => {
    itemsOfObject(object, paint, node.look.opacity).forEach((item) => {
      items.push(item);
    });
  });
  kit.dispose();
  return items;
}

/**
 * O(objects + generated vertices) Pushes a node's drawables and its children's onto `out`. A hidden node hides its
 * whole subtree, as the WebGL graph does. Complexity note: the world matrix is composed once per node.
 */
function nodeItems(node: ResolvedNode, parent: Matrix4, out: IsoItem[]): void {
  if (!node.look.visible) return;
  const world = new Matrix4().multiplyMatrices(parent, localMatrix(node.transform));
  contentItems(node, world).forEach((item) => {
    out.push(item);
  });
  node.children.forEach((child) => {
    nodeItems(child, world, out);
  });
}

/**
 * O(objects + generated vertices log vertices) Every drawable of the spec under `scope`, sorted by depth so the
 * farthest is drawn first (painter's order). The sort is stable, so equal depths keep tree order.
 */
export function isoItems(props: Space3dProps, scope: Scope): IsoItem[] {
  const out: IsoItem[] = [];
  resolveSpec(props, scope).forEach((node) => {
    nodeItems(node, new Matrix4(), out);
  });
  return out.sort((a, b) => a.depth - b.depth);
}
