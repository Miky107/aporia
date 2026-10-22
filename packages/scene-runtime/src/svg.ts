import { h, type VNode } from "./vdom/index.js";

const XMLNS = "http://www.w3.org/2000/svg";

export interface RootContent {
  readonly width: number;
  readonly height: number;
  readonly a11yText: string;
  readonly title: string;
  /** BCP-47 tag of the text the runtime wrote. */
  readonly lang: string;
  readonly children: readonly VNode[];
}

/** Root `<svg role="img">` with the alt text as `aria-label`, `<title>`, `<desc>` (ADR-029 §9) and the language of its text. */
export function rootSvg({ width, height, a11yText, title, lang, children }: RootContent): VNode {
  return h(
    "svg",
    {
      xmlns: XMLNS,
      viewBox: `0 0 ${String(width)} ${String(height)}`,
      width,
      height,
      role: "img",
      "aria-label": a11yText,
      lang,
    },
    [h("title", {}, [title]), h("desc", {}, [a11yText]), ...children],
  );
}
