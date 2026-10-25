import type { VNode } from "@aporia/scene-runtime/vdom";
import type { MathGraphic, ResolvedNode, StageContext } from "../types.js";
import { resourceId, resourceComponent } from "./ids.js";
import { mathParts } from "./math-parts.js";
import { roleInk } from "./ink.js";
const cache = new WeakMap<MathGraphic, Map<string, VNode>>();
/** Every mounted copy gets private fragment ids; authored part identities remain stable. */
export function svgMark(node: ResolvedNode, context: StageContext): VNode[] {
  const graphic = context.prepared?.graphics?.[node.source.id];
  if (!graphic) throw new Error("SVG must be prepared before drawing");
  const prefix = resourceId(context, node.source.id);
  let entries = cache.get(graphic);
  if (!entries) {
    entries = new Map();
    cache.set(graphic, entries);
  }
  let tree = entries.get(prefix);
  if (!tree) {
    tree = namespaced(graphic.tree, prefix);
    entries.set(prefix, tree);
  }
  const width = Number(node.props["width"]),
    height = Number(node.props["height"]),
    scale = Math.min(width / graphic.width, height / graphic.height);
  const posed = mathParts(tree, node.source.id, context.pose, {
    graphic,
    size: scale,
    drawing: node.props,
    ink: (role) => roleInk(role, context.theme),
  });
  return [
    {
      ...posed,
      attrs: {
        ...posed.attrs,
        width,
        height,
        overflow: "visible",
        preserveAspectRatio: "xMidYMid meet",
      },
    },
  ];
}
function namespaced(tree: VNode, prefix: string): VNode {
  return {
    ...tree,
    attrs: Object.fromEntries(
      Object.entries(tree.attrs).map(([name, value]) => [
        name,
        name === "id"
          ? `${prefix}-${resourceComponent(String(value))}`
          : typeof value === "string"
            ? reference(name, value, prefix)
            : value,
      ]),
    ),
    children: tree.children.map((child) =>
      typeof child === "object" ? namespaced(child, prefix) : child,
    ),
  };
}
function reference(name: string, value: string, prefix: string): string {
  if (name === "href" || name === "xlink:href")
    return `#${prefix}-${resourceComponent(value.slice(1))}`;
  return value.replace(
    /url\(#([A-Za-z][\w-]*)\)/g,
    (_, id: string) => `url(#${prefix}-${resourceComponent(id)})`,
  );
}
