import { createElement, memo } from "react";
import type { ReactNode } from "react";

import type { VChild, VNode } from "./runtime-adapter";

const PASSTHROUGH = /^(aria|data)-/;

/** `stroke-width` -> `strokeWidth`; aria-* and data-* keep their names. */
export function reactPropName(name: string): string {
  if (name === "class") {
    return "className";
  }
  if (name === "xlink:href") {
    return "xlinkHref";
  }
  return PASSTHROUGH.test(name)
    ? name
    : name.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase());
}

/** `fill:red;stroke-width:2` -> `{ fill: "red", strokeWidth: "2" }`; custom properties keep their name. */
export function parseStyle(css: string): Record<string, string> {
  return Object.fromEntries(
    css
      .split(";")
      .map((declaration) => declaration.split(/:(.*)/s))
      .filter(([name, value]) => name?.trim() && value !== undefined)
      .map(([name = "", value = ""]) => [
        name.trim().startsWith("--") ? name.trim() : reactPropName(name.trim()),
        value.trim(),
      ]),
  );
}

type ReactProps = Record<string, string | number | Record<string, string>>;

function reactProps(attrs: VNode["attrs"]): ReactProps {
  return Object.fromEntries(
    Object.entries(attrs).map(([name, value]) => [
      reactPropName(name),
      name === "style" ? parseStyle(String(value)) : value,
    ]),
  );
}

/** Sibling keys: position plus the node id when it has one, so a moved or re-typed node remounts. */
function keyOf(child: VNode, index: number): string {
  const id = child.attrs["data-key"] ?? child.attrs["data-id"] ?? child.attrs.id;
  return id === undefined ? String(index) : `${String(index)}:${String(id)}`;
}

function renderChild(child: VChild, index: number): ReactNode {
  return typeof child === "string" ? child : <SceneNode key={keyOf(child, index)} node={child} />;
}

/**
 * One virtual SVG element as a React element. Memoized on the node's identity: after
 * advanceFrame, subtrees the diff left alone are the same object and are skipped.
 */
export const SceneNode = memo(function SceneNode({ node }: { readonly node: VNode }): ReactNode {
  return createElement(node.tag, reactProps(node.attrs), node.children.map(renderChild));
});
