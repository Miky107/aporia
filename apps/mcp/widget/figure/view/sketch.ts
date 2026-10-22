// Drawing a predicted shape on the figure (`expects.kind: shape`): pointer strokes over the stage's overlay, normalised to
// [0,1]² with y down, plus a keyboard path for people who do not draw (arrow keys move a pen, Enter adds a point).
import type { Point } from "../predict/draft.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const PEN_STEP = 0.05;
const MAX_POINTS = 400;

export interface SketchPad {
  clear(): void;
  dispose(): void;
}

const clamp01 = (n: number): number => Math.max(0, Math.min(1, n));

/** `d` of a polyline through normalised points in a 100×100 box. O(points). */
export const pathOf = (points: readonly Point[]): string =>
  points
    .map((p, i) => `${i === 0 ? "M" : "L"}${String(p[0] * 100)} ${String(p[1] * 100)}`)
    .join(" ");

const ARROWS: Readonly<Record<string, Point>> = {
  ArrowLeft: [-PEN_STEP, 0],
  ArrowRight: [PEN_STEP, 0],
  ArrowUp: [0, -PEN_STEP],
  ArrowDown: [0, PEN_STEP],
};

function svgParts(doc: Document): {
  svg: SVGSVGElement;
  path: SVGPathElement;
  pen: SVGCircleElement;
} {
  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("class", "sketch");
  const path = doc.createElementNS(SVG_NS, "path");
  path.setAttribute("vector-effect", "non-scaling-stroke");
  const pen = doc.createElementNS(SVG_NS, "circle");
  pen.setAttribute("r", "1.6");
  pen.setAttribute("class", "pen");
  svg.append(path, pen);
  return { svg, path, pen };
}

/** The stroke being drawn and the operations pointer and keyboard input perform on it. */
interface Stroke {
  press: (e: PointerEvent) => void;
  move: (e: PointerEvent) => void;
  release: () => void;
  key: (e: KeyboardEvent) => void;
  clear: () => void;
  render: () => void;
}

/** Keeps the stroke of `overlay` and draws it into `path` and `pen`; `onChange` receives it after each change. */
function strokeOf(
  overlay: HTMLElement,
  parts: { path: SVGPathElement; pen: SVGCircleElement },
  onChange: (points: readonly Point[]) => void,
): Stroke {
  let points: Point[] = [];
  let drawing = false;
  let cursor: Point = [0.5, 0.5];
  const render = (): void => {
    parts.path.setAttribute("d", pathOf(points));
    parts.pen.setAttribute("cx", String(cursor[0] * 100));
    parts.pen.setAttribute("cy", String(cursor[1] * 100));
  };
  const add = (p: Point): void => {
    if (points.length >= MAX_POINTS) return;
    points = [...points, p];
    cursor = p;
    render();
    onChange(points);
  };
  const at = (e: PointerEvent): Point => {
    const r = overlay.getBoundingClientRect();
    return [
      clamp01((e.clientX - r.left) / Math.max(1, r.width)),
      clamp01((e.clientY - r.top) / Math.max(1, r.height)),
    ];
  };
  return {
    press: (e) => {
      drawing = true;
      points = [];
      add(at(e));
    },
    move: (e) => {
      if (drawing) add(at(e));
    },
    release: () => {
      drawing = false;
    },
    key: (e) => {
      const move = ARROWS[e.key];
      if (move) cursor = [clamp01(cursor[0] + move[0]), clamp01(cursor[1] + move[1])];
      if (e.key === "Enter" || e.key === " ") add(cursor);
      if (!move && e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      render();
    },
    clear: () => {
      points = [];
      render();
      onChange(points);
    },
    render,
  };
}

/** The DOM listeners that feed pointer and keyboard input into `stroke`. */
function listenersOf(stroke: Stroke): [string, (e: Event) => void][] {
  return [
    [
      "pointerdown",
      (e) => {
        stroke.press(e as PointerEvent);
      },
    ],
    [
      "pointermove",
      (e) => {
        stroke.move(e as PointerEvent);
      },
    ],
    [
      "pointerup",
      () => {
        stroke.release();
      },
    ],
    [
      "pointerleave",
      () => {
        stroke.release();
      },
    ],
    [
      "keydown",
      (e) => {
        stroke.key(e as KeyboardEvent);
      },
    ],
  ];
}

/** Turns `overlay` into a sketch pad; `onChange` receives the stroke after each change. O(1) per pointer event. */
export function sketchPad(
  overlay: HTMLElement,
  label: string,
  onChange: (points: readonly Point[]) => void,
): SketchPad {
  const { svg, path, pen } = svgParts(overlay.ownerDocument);
  const stroke = strokeOf(overlay, { path, pen }, onChange);
  const listeners = listenersOf(stroke);
  overlay.classList.add("drawing");
  overlay.setAttribute("tabindex", "0");
  overlay.setAttribute("role", "application");
  overlay.setAttribute("aria-label", label);
  overlay.replaceChildren(svg);
  listeners.forEach(([type, fn]) => {
    overlay.addEventListener(type, fn);
  });
  stroke.render();
  return {
    clear: stroke.clear,
    dispose: () => {
      listeners.forEach(([type, fn]) => {
        overlay.removeEventListener(type, fn);
      });
      overlay.classList.remove("drawing");
      for (const a of ["tabindex", "role", "aria-label"]) overlay.removeAttribute(a);
      overlay.replaceChildren();
    },
  };
}
