/**
 * Which figure the learner gets once the slow layer has loaded cleanly. Loading is not enough to replace the fast
 * scene: the slow figure takes its place only when the fast one is degraded (a fallback table or text) or when the
 * slow one draws strictly more. Otherwise it is offered as an alternate view and the learner chooses.
 *
 * "Draws more" is counted the same way on both sides, in the app for the fast scene and in the sandbox for the slow
 * one (the sandbox bootstrap carries a twin of `drawnIn`; a test keeps them in agreement): shapes painted, and texts
 * that name something (a text with no letter is a tick or a number, not a part).
 */

/** What a figure paints. */
export interface Drawn {
  readonly shapes: number;
  readonly texts: number;
}

export type View = "slow" | "offer";

export interface SwapInput {
  /** The fast scene as painted now. */
  readonly fast: Drawn;
  /** The fast scene shows a degradation notice (a simplified drawing, a table or a text instead of the figure). */
  readonly fastDegraded: boolean;
  /** What the slow figure reported drawing; undefined when it did not say. */
  readonly slow: Drawn | undefined;
}

const SHAPES = "path,circle,ellipse,rect,line,polygon,polyline,image";
/** Elements that define paint without painting (gradients, clips, markers). */
const DEFINITIONS = "defs,clipPath,mask,pattern,marker";
const NAMED = /\p{L}/u;

/** O(nodes) The shapes and the named texts under `root`. */
export function drawnIn(root: ParentNode): Drawn {
  const painted = (node: Element): boolean => node.closest(DEFINITIONS) === null;
  const shapes = [...root.querySelectorAll(SHAPES)].filter(painted).length;
  const texts = [...root.querySelectorAll("text")].filter(
    (node) => painted(node) && NAMED.test(node.textContent),
  ).length;
  return { shapes, texts };
}

/** O(nodes) Whether the fast scene carries a degradation notice (`DegradationNotice` marks it with `data-rung`). */
export const degradedIn = (root: ParentNode): boolean => root.querySelector("[data-rung]") !== null;

/** O(1) Whether a figure painted nothing at all. */
export const isBlank = (drawn: Drawn): boolean => drawn.shapes + drawn.texts === 0;

/**
 * O(1) Whether `slow` is strictly richer than `fast`: at least as many shapes and as many named texts, and more of one.
 * A fast scene that painted nothing measurable is never beaten, because nothing then says what would be lost.
 */
export function richer(slow: Drawn, fast: Drawn): boolean {
  if (isBlank(fast)) return false;
  const atLeast = slow.shapes >= fast.shapes && slow.texts >= fast.texts;
  return atLeast && (slow.shapes > fast.shapes || slow.texts > fast.texts);
}

/** O(1) `slow` replaces the fast scene when that one is degraded or when it is strictly richer; otherwise it is offered. */
export function decideView({ fast, fastDegraded, slow }: SwapInput): View {
  if (fastDegraded) return "slow";
  return slow !== undefined && richer(slow, fast) ? "slow" : "offer";
}
