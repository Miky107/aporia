import type { VChild, VNode } from "./vnode.js";

const ESCAPES: Readonly<Record<string, string>> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const escape = (text: string): string => text.replace(/[&<>"]/g, (c) => ESCAPES[c] ?? c);

const attrsToString = (attrs: VNode["attrs"]): string =>
  Object.entries(attrs)
    .map(([name, value]) => ` ${name}="${escape(String(value))}"`)
    .join("");

function serializeChild(child: VChild): string {
  return typeof child === "string" ? escape(child) : toSvgString(child);
}

/** Serializes a virtual tree to an SVG string. */
export function toSvgString(node: VNode): string {
  const open = `<${node.tag}${attrsToString(node.attrs)}`;
  return node.children.length === 0
    ? `${open}/>`
    : `${open}>${node.children.map(serializeChild).join("")}</${node.tag}>`;
}
