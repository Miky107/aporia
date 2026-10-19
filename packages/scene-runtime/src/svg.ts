import { h, type VNode } from "./vdom/index.js";

const XMLNS = "http://www.w3.org/2000/svg";

export interface RootContent {
  readonly width: number;
  readonly height: number;
  readonly a11yText: string;
  readonly title: string;
  readonly children: readonly VNode[];
}

/** Root `<svg role="img">` with the alt text as `aria-label`, `<title>` and `<desc>` (ADR-029 §9). */
export function rootSvg({ width, height, a11yText, title, children }: RootContent): VNode {
  return h(
    "svg",
    { xmlns: XMLNS, viewBox: `0 0 ${String(width)} ${String(height)}`, width, height, role: "img", "aria-label": a11yText, lang: "es" },
    [h("title", {}, [title]), h("desc", {}, [a11yText]), ...children],
  );
}
