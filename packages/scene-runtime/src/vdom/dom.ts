// The 2D runtime's virtual SVG painted into the live DOM: one DOM node per VChild (text nodes for strings), so the
// child indices of a `PatchOp` path address the same nodes, and patches apply in place without re-serializing.
import type { PatchOp } from "./patch.js";
import type { VNode } from "./vnode.js";

type VChild = VNode | string;

const SVG_NS = "http://www.w3.org/2000/svg";
const XLINK_NS = "http://www.w3.org/1999/xlink";
const XML_NS = "http://www.w3.org/XML/1998/namespace";

function setAttr(el: Element, name: string, value: string | number): void {
  const text = String(value);
  if (name.startsWith("xlink:")) el.setAttributeNS(XLINK_NS, name, text);
  else if (name.startsWith("xml:")) el.setAttributeNS(XML_NS, name, text);
  else el.setAttribute(name, text);
}

function unsetAttr(el: Element, name: string): void {
  if (name.startsWith("xlink:")) el.removeAttributeNS(XLINK_NS, name.slice(6));
  else el.removeAttribute(name);
}

/** Builds the DOM for a virtual child, in the SVG namespace. O(size of the subtree). */
export function toDom(child: VNode, doc: Document): Element;
export function toDom(child: VChild, doc: Document): Node;
export function toDom(child: VChild, doc: Document): Node {
  if (typeof child === "string") return doc.createTextNode(child);
  const el = doc.createElementNS(SVG_NS, child.tag);
  for (const [name, value] of Object.entries(child.attrs)) setAttr(el, name, value);
  for (const c of child.children) el.append(toDom(c, doc));
  return el;
}

/** The key `childKeys` gives a DOM node: `data-key`, `data-id`, `data-layer`, else `~tag` / `~text`. O(1). */
function baseKey(node: ChildNode): string {
  if (!(node instanceof Element)) return "~text";
  const explicit =
    node.getAttribute("data-key") ??
    node.getAttribute("data-id") ??
    node.getAttribute("data-layer");
  return explicit ?? `~${node.tagName}`;
}

/** Keys of the DOM children, with `#n` suffixes for repeats, matching the runtime's `childKeys`. O(n). */
export function domChildKeys(parent: Node): string[] {
  const seen = new Map<string, number>();
  return Array.from(parent.childNodes, (node) => {
    const base = baseKey(node);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}#${String(count)}`;
  });
}

function nodeAt(root: Node, path: readonly number[]): Node | undefined {
  let node: Node | undefined = root;
  for (const i of path) {
    if (!node) return undefined;
    node = node.childNodes[i];
  }
  return node;
}

function reorder(parent: Node, keys: readonly string[]): void {
  const current = domChildKeys(parent);
  const byKey = new Map(current.map((key, i) => [key, parent.childNodes[i]]));
  const ordered = keys.flatMap((key) => byKey.get(key) ?? []);
  for (const node of ordered) parent.appendChild(node);
}

/** Applies an op that keeps `target` in place. O(depth + siblings). */
function mutate(target: Node, op: Exclude<PatchOp, { op: "replace" }>, doc: Document): void {
  switch (op.op) {
    case "set":
      if (target instanceof Element) setAttr(target, op.name, op.value);
      return;
    case "unset":
      if (target instanceof Element) unsetAttr(target, op.name);
      return;
    case "insert":
      target.insertBefore(toDom(op.node, doc), target.childNodes[op.index] ?? null);
      return;
    case "remove":
      target.childNodes[op.index]?.remove();
      return;
    case "reorder":
      reorder(target, op.keys);
  }
}

function applyOne(root: Node, op: PatchOp, doc: Document): Node {
  const target = nodeAt(root, op.path);
  if (!target) return root;
  if (op.op !== "replace") {
    mutate(target, op, doc);
    return root;
  }
  const next = toDom(op.node, doc);
  target.parentNode?.replaceChild(next, target);
  return target === root ? next : root;
}

/**
 * Applies runtime patches to the painted DOM in order, as `applyPatch` does to the virtual tree. Returns the root,
 * which changes only when an op replaces it. O(ops × (depth + siblings)).
 */
export function applyDomPatch(root: Node, ops: readonly PatchOp[]): Node {
  const doc = root.ownerDocument ?? document;
  return ops.reduce((current, op) => applyOne(current, op, doc), root);
}
