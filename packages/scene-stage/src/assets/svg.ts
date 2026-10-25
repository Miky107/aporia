import { expandedSvgBudget } from "./svg-budget.js";
import { SaxesParser } from "saxes";
import { h, type VNode } from "@aporia/scene-runtime/vdom";
import { toSvgString } from "@aporia/scene-runtime";
import type { MathGraphic } from "../types.js";
import { mathGeometry } from "../math/geometry.js";
import { svgLength } from "../math/svg-shapes.js";
import { normalizeSvgOpacity } from "./svg-opacity.js";
const TAGS = new Set(
  "svg g defs path rect circle ellipse line polyline polygon text tspan title desc clipPath mask linearGradient radialGradient stop symbol use".split(
    " ",
  ),
);
const ATTRS = new Set(
  "id xmlns xmlns:xlink xlink:href href viewBox width height x y x1 x2 y1 y2 cx cy r rx ry d points transform fill fill-rule fill-opacity stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset stroke-opacity opacity clip-path clip-rule mask offset stop-color stop-opacity gradientUnits gradientTransform spreadMethod fx fy text-anchor dominant-baseline font-family font-size font-style font-weight dx dy preserveAspectRatio".split(
    " ",
  ),
);
interface MutableNode {
  tag: string;
  attrs: Record<string, string>;
  children: (MutableNode | string)[];
}
/** Parse XML, reject executable/network content, and retain author-supplied part identities. */
export function importSvg(source: string): MathGraphic {
  if (new TextEncoder().encode(source).length > 1024 * 1024)
    throw new Error("SVG exceeds 1 MiB budget");
  const parser = new SaxesParser({ xmlns: false }),
    stack: MutableNode[] = [],
    ids = new Set<string>();
  let root: MutableNode | undefined,
    count = 0,
    vertices = 0,
    textLength = 0;
  parser.on("doctype", () => {
    throw new Error("SVG doctypes are unsupported");
  });
  parser.on("processinginstruction", () => {
    throw new Error("SVG processing instructions are unsupported");
  });
  parser.on("opentag", (tag) => {
    if (!TAGS.has(tag.name) || ++count > 4096 || stack.length > 24)
      throw new Error("unsupported or oversized SVG structure");
    vertices += geometryCost(tag.attributes);
    if (vertices > 50000) throw new Error("SVG exceeds geometry budget");
    const attrs = attributes(tag.attributes, ids),
      node: MutableNode = { tag: tag.name, attrs, children: [] };
    const parent = stack.at(-1);
    if (parent) parent.children.push(node);
    else root = node;
    stack.push(node);
  });
  const text = (value: string): void => {
    textLength += value.length;
    if (textLength > 20000) throw new Error("SVG exceeds text budget");
    if (value.trim() || stack.some((n) => n.tag === "text" || n.tag === "tspan"))
      stack.at(-1)?.children.push(value);
  };
  parser.on("text", text);
  parser.on("cdata", text);
  parser.on("closetag", () => {
    stack.pop();
  });
  parser.write(source).close();
  if (!root || root.tag !== "svg") throw new Error("asset must have an SVG root");
  const { tree, view } = normalizedRoot(root);
  validateReferences(tree, ids);
  expandedSvgBudget(tree);
  const geometry = mathGeometry(tree, 1);
  const serialized = toSvgString(asVNode(root, false));
  if (new TextEncoder().encode(serialized).length > 1024 * 1024)
    throw new Error("normalized SVG exceeds 1 MiB budget");
  return {
    svg: serialized,
    tree,
    width: view[2],
    height: view[3],
    parts: [...ids],
    ...geometry,
  };
}
function normalizedRoot(root: MutableNode): {
  tree: VNode;
  view: [number, number, number, number];
} {
  root.attrs["fill"] ??= "currentColor";
  root.attrs["stroke"] ??= "none";
  root.attrs["stroke-width"] ??= "1";
  // An imported asset preserves its intrinsic aspect; nested authored viewports keep their own policy.
  root.attrs["preserveAspectRatio"] = "xMidYMid meet";
  normalizeSvgOpacity(root);
  // The root identity belongs to the artwork inside its viewport, like any other movable part.
  const rootId = root.attrs["id"];
  if (rootId) {
    delete root.attrs["id"];
    root.children = [{ tag: "g", attrs: { id: rootId }, children: root.children }];
  }
  const view = dimensions(root);
  root.attrs["viewBox"] ??= view.join(" ");
  const tree = asVNode(root);
  return { tree, view };
}
function attributes(raw: Record<string, string>, ids: Set<string>): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const [name, value] of Object.entries(raw)) {
    if (name === "xmlns" && value !== "http://www.w3.org/2000/svg")
      throw new Error("SVG namespace must be standard");
    if (!ATTRS.has(name) || value.length > 60000)
      throw new Error(`unsupported SVG attribute: ${name}`);
    if (name === "id") {
      if (!/^[A-Za-z][\w-]{0,60}$/.test(value) || ids.has(value))
        throw new Error("SVG part ids must be unique simple identifiers");
      ids.add(value);
    }
    validateLink(name, value);
    validateOpacity(name, value);
    attrs[name] = value;
  }
  return attrs;
}
function validateOpacity(name: string, value: string): void {
  if (!name.endsWith("opacity")) return;
  const raw = value.trim();
  if (/^(?:inherit|initial|unset)$/i.test(raw)) return;
  if (
    /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?%?$/i.test(raw) &&
    Number.isFinite(Number(raw.replace(/%$/, "")))
  )
    return;
  throw new Error("SVG paint opacity requires a number, percentage or inheritance keyword");
}
function asVNode(node: MutableNode, parts = true): VNode {
  return h(
    node.tag,
    { ...node.attrs, ...(parts && node.attrs["id"] ? { "data-math-part": node.attrs["id"] } : {}) },
    node.children.map((child) => (typeof child === "string" ? child : asVNode(child, parts))),
  );
}
function dimensions(tree: Pick<VNode, "attrs">): [number, number, number, number] {
  const raw = String(
    tree.attrs["viewBox"] ??
      `0 0 ${String(svgLength(tree.attrs["width"], 0))} ${String(svgLength(tree.attrs["height"], 0))}`,
  )
    .trim()
    .split(/[ ,]+/)
    .map(Number);
  if (
    raw.length !== 4 ||
    !raw.every(Number.isFinite) ||
    !(Number(raw[2]) > 0 && Number(raw[3]) > 0) ||
    Math.max(Number(raw[2]), Number(raw[3])) > 100000
  )
    throw new Error("SVG requires a bounded numeric viewBox");
  return raw as [number, number, number, number];
}
function validateReferences(tree: VNode, ids: ReadonlySet<string>): void {
  const edges = new Map<string, string[]>();
  const visit = (node: VNode, owner: string): void => {
    const id = String(node.attrs["id"] ?? owner),
      refs = Object.entries(node.attrs)
        .filter(
          ([key, value]) =>
            key === "href" || key === "xlink:href" || String(value).startsWith("url(#"),
        )
        .flatMap(([, v]) => String(v).match(/#[A-Za-z][\w-]*/g) ?? [])
        .map((s) => s.slice(1));
    if (id !== owner) edges.set(owner, [...(edges.get(owner) ?? []), id]);
    for (const ref of refs) {
      if (!ids.has(ref)) throw new Error(`missing SVG fragment: ${ref}`);
    }
    edges.set(id, [...(edges.get(id) ?? []), ...refs.filter((r) => ids.has(r))]);
    for (const child of node.children) if (typeof child === "object") visit(child, id);
  };
  visit(tree, "_root");
  const active = new Set<string>(),
    depths = new Map<string, number>();
  const walk = (id: string): number => {
    const prior = depths.get(id);
    if (prior !== undefined) return prior;
    if (active.has(id) || active.size > 24) throw new Error("cyclic or deep SVG references");
    active.add(id);
    const depth = 1 + Math.max(0, ...(edges.get(id) ?? []).map(walk));
    if (depth > 24) throw new Error("cyclic or deep SVG references");
    active.delete(id);
    depths.set(id, depth);
    return depth;
  };
  for (const id of edges.keys()) walk(id);
}

function validateLink(name: string, value: string): void {
  if (value.includes("\\"))
    throw new Error("SVG presentation attributes cannot contain CSS escapes");
  if (/url\s*\(/i.test(value) && !/^url\(#[A-Za-z][\w-]{0,60}\)$/.test(value))
    throw new Error("SVG can reference only its own fragments");
  if ((name === "href" || name === "xlink:href") && !/^#[A-Za-z][\w-]{0,60}$/.test(value))
    throw new Error("external SVG references are unsupported");
}

function geometryCost(attrs: Record<string, string>): number {
  return [attrs["d"], attrs["points"]].reduce<number>(
    (sum, value) =>
      sum +
      (value ? Math.ceil((value.match(/[+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?/gi)?.length ?? 0) / 2) : 0),
    0,
  );
}
