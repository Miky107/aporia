// The figure's box: a skeleton with the final size while loading, the SVG host and the layer the external engines fill. Its height follows its width and the drawing's aspect, so nothing jumps when it paints.
// Elements of the figure carry `data-id` (primitive) or `data-key` (part, row): a tap on one highlights it.
import { el } from "../../shared/dom.js";
import type { Aspect } from "./aspect.js";

export interface StageOptions {
  /** A tap or Enter on an element of the figure, with a label to show and to say. */
  readonly onTap: (id: string, label: string, node: Element) => void;
  /** The box's width changed (after layout). */
  readonly onResize: (width: number) => void;
}

export interface StageView {
  readonly el: HTMLElement;
  readonly host: HTMLElement;
  readonly layer: HTMLElement;
  width(): number;
  setHeight(height: number): void;
  setLoading(loading: boolean): void;
  /** The figure in words, for screen readers. */
  describe(text: string): void;
  /** Highlights the elements of `ids` once and returns their labels. O(elements). */
  highlight(ids: readonly string[]): string[];
  markSelected(ids: readonly string[]): void;
  /**
   * Freezes the painted figure as a still copy on top, so a new version paints under it; the returned function fades the
   * copy out (at once under reduced motion). No skeleton, no jump.
   */
  crossfade(reducedMotion: boolean): () => void;
  /** Makes `targets` reachable by keyboard as buttons ([] = every element with a key); undefined turns it off. */
  setTappable(targets: readonly string[] | undefined): void;
  dispose(): void;
}

/** Width the figure is laid out at before the box has one (the host's narrowest common width). */
export const DEFAULT_WIDTH = 390;
const ADDED_MS = 2400;
const LABEL_MAX = 60;

/**
 * Figure height for `width`: the drawing's own `aspect` plus the room the runtime keeps around it when the scene has one,
 * else about square on phones and 5:3 on desktop; capped by `maxHeight`. O(1).
 */
export function figureHeight(width: number, maxHeight = Infinity, aspect?: Aspect): number {
  const ratio = width < 520 ? 0.92 : width < 760 ? 0.72 : 0.6;
  const natural = aspect ? (width - aspect.padX) / aspect.ratio + aspect.padY : width * ratio;
  return Math.round(Math.max(220, Math.min(maxHeight, 620, natural)));
}

const idOf = (node: Element): string | undefined =>
  node.getAttribute("data-key") ?? node.getAttribute("data-id") ?? undefined;

/** The words for an element: its aria-label, its `<title>`, its short text, else its id. O(subtree). */
export function labelOf(node: Element): string {
  const aria = node.getAttribute("aria-label");
  if (aria) return aria;
  const title = Array.from(node.children)
    .find((c) => c.tagName.toLowerCase() === "title")
    ?.textContent.trim();
  if (title) return title;
  const text = node.textContent.trim();
  return text !== "" && text.length <= LABEL_MAX ? text : (idOf(node) ?? "");
}

/** Attributes that name a piece inside a primitive: illustration parts, assembly pieces, code spans, keyed rows and nodes. */
const PIECE_ATTRS = ["data-part", "data-piece", "data-span", "data-key"] as const;

/** O(subtree) The pieces of `scope` named `piece`, as drawn now (a ghost or a copy of another pose carries none of these). */
function piecesOf(scope: Element, piece: string): Element[] {
  const names = new Set([piece, `part:${piece}`, `node:${piece}`]);
  return Array.from(scope.querySelectorAll("*")).filter((n) =>
    PIECE_ATTRS.some((a) => names.has(n.getAttribute(a) ?? "")),
  );
}

/** O(elements) What a target ref names: an element keyed `ref`, else for `<primitive>.<piece>` that piece of the primitive. */
function refElements(keyed: readonly Element[], ref: string): Element[] {
  const direct = keyed.filter((n) => idOf(n) === ref);
  const dot = ref.indexOf(".");
  if (direct.length > 0 || dot < 1) return direct;
  const primitive = ref.slice(0, dot);
  return keyed
    .filter((n) => n.getAttribute("data-id") === primitive)
    .flatMap((n) => piecesOf(n, ref.slice(dot + 1)));
}

/** Elements of `root` that `ids` name: keys, primitive ids and `<primitive>.<piece>` refs, each once. O(ids × elements). */
export function elementsOf(root: Element, ids: readonly string[]): Element[] {
  const keyed = Array.from(root.querySelectorAll("[data-key],[data-id]"));
  return Array.from(new Set(ids.flatMap((ref) => refElements(keyed, ref))));
}

function tapTarget(e: Event, host: HTMLElement): Element | undefined {
  const target = e.target instanceof Element ? e.target.closest("[data-key],[data-id]") : null;
  return target && host.contains(target) ? target : undefined;
}

function observeWidth(box: HTMLElement, onResize: (width: number) => void): () => void {
  if (typeof ResizeObserver !== "function") return () => undefined;
  let last = 0;
  const observer = new ResizeObserver((entries) => {
    const width = Math.round(entries[0]?.contentRect.width ?? 0);
    if (width > 0 && Math.abs(width - last) >= 2) {
      last = width;
      onResize(width);
    }
  });
  observer.observe(box);
  return () => {
    observer.disconnect();
  };
}

function tappable(host: HTMLElement, targets: readonly string[] | undefined): void {
  for (const n of Array.from(host.querySelectorAll("[data-tappable]"))) {
    n.removeAttribute("data-tappable");
    n.removeAttribute("tabindex");
    n.removeAttribute("role");
  }
  if (!targets) return;
  const nodes =
    targets.length > 0
      ? elementsOf(host, targets)
      : Array.from(host.querySelectorAll("[data-key]"));
  for (const n of nodes) {
    n.setAttribute("data-tappable", "");
    n.setAttribute("tabindex", "0");
    n.setAttribute("role", "button");
    if (!n.hasAttribute("aria-label")) n.setAttribute("aria-label", labelOf(n));
  }
}

const FADE_MS = 220;

/** A still copy of the painted drawing over `box`; the returned function fades it out and removes it. O(subtree). */
function stillCopy(box: HTMLElement, host: HTMLElement, reducedMotion: boolean): () => void {
  const ghost = el("div", { class: "fade-ghost", attrs: { "aria-hidden": "true" } });
  for (const child of Array.from(host.childNodes)) ghost.append(child.cloneNode(true));
  box.append(ghost);
  let gone = false;
  return () => {
    if (gone) return;
    gone = true;
    if (reducedMotion) {
      ghost.remove();
      return;
    }
    ghost.classList.add("is-fading");
    setTimeout(() => {
      ghost.remove();
    }, FADE_MS + 40);
  };
}

/** A click or key handler that reports the tapped element of `host` (Enter and Space only for keys). */
function tapHandler(host: HTMLElement, onTap: StageOptions["onTap"]): (e: Event) => void {
  return (e) => {
    const target = tapTarget(e, host);
    const id = target ? idOf(target) : undefined;
    if (!target || id === undefined) return;
    if (e instanceof KeyboardEvent && (e.key === "Enter" || e.key === " ")) e.preventDefault();
    else if (e instanceof KeyboardEvent) return;
    onTap(id, labelOf(target), target);
  };
}

export function stageView(o: StageOptions): StageView {
  const host = el("div", { class: "svg-host" });
  const layer = el("div", { class: "externals" });
  const box = el("div", { class: "stage-box skeleton" }, [host, layer]);
  const description = el("p", { class: "sr" });
  const root = el("figure", { class: "stage" }, [box, description]);
  const tap = tapHandler(host, o.onTap);
  host.addEventListener("click", tap);
  host.addEventListener("keydown", tap);
  const unobserve = observeWidth(box, o.onResize);
  const timers = new Set<ReturnType<typeof setTimeout>>();
  return {
    el: root,
    host,
    layer,
    width: () => Math.round(box.clientWidth) || DEFAULT_WIDTH,
    setHeight: (h) => {
      box.style.height = `${String(h)}px`;
    },
    setLoading: (loading) => {
      box.classList.toggle("skeleton", loading);
      box.setAttribute("aria-busy", String(loading));
    },
    describe: (text) => {
      description.textContent = text;
    },
    highlight: (ids) => {
      const found = elementsOf(host, ids);
      for (const n of found) n.classList.add("is-added");
      const timer = setTimeout(() => {
        found.forEach((n) => {
          n.classList.remove("is-added");
        });
        timers.delete(timer);
      }, ADDED_MS);
      timers.add(timer);
      return found.map(labelOf);
    },
    markSelected: (ids) => {
      for (const n of Array.from(host.querySelectorAll(".is-selected")))
        n.classList.remove("is-selected");
      for (const n of elementsOf(host, ids)) n.classList.add("is-selected");
    },
    setTappable: (targets) => {
      tappable(host, targets);
    },
    crossfade: (reducedMotion) => stillCopy(box, host, reducedMotion),
    dispose: () => {
      unobserve();
      timers.forEach(clearTimeout);
    },
  };
}
