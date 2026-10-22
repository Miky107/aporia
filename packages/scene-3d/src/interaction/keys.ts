/** What a key press asks the scene to do. The mount turns each intent into state changes. */
export type KeyIntent =
  | { readonly kind: "focus"; readonly step: 1 | -1 }
  | { readonly kind: "tab"; readonly step: 1 | -1 }
  | { readonly kind: "orbit"; readonly dTheta: number; readonly dPhi: number }
  | { readonly kind: "zoom"; readonly factor: number }
  | { readonly kind: "select" }
  | { readonly kind: "clear" }
  | { readonly kind: "reset" };

/** Radians per key press for Shift+arrow orbit. */
export const KEY_TURN = 0.12;
/** Zoom factor per `+`, `=` or `-` press. */
export const KEY_ZOOM = 0.9;

const FOCUS: Readonly<Record<string, 1 | -1>> = {
  ArrowRight: 1,
  ArrowDown: 1,
  PageDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
  PageUp: -1,
};
const TURN: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-KEY_TURN, 0],
  ArrowRight: [KEY_TURN, 0],
  ArrowUp: [0, -KEY_TURN],
  ArrowDown: [0, KEY_TURN],
};
const ZOOM: Readonly<Record<string, number>> = { "+": KEY_ZOOM, "=": KEY_ZOOM, "-": 1 / KEY_ZOOM };
const ACTION: Readonly<Record<string, KeyIntent>> = {
  Enter: { kind: "select" },
  " ": { kind: "select" },
  Escape: { kind: "clear" },
  Home: { kind: "reset" },
  "0": { kind: "reset" },
};

/** Own-property lookup, so keys such as "constructor" never match the prototype. */
const own = <T>(table: Readonly<Record<string, T>>, key: string): T | undefined =>
  Object.hasOwn(table, key) ? table[key] : undefined;

/** O(1) Key → intent. Plain arrows move focus, Shift+arrows orbit, Tab steps focus, +/- zoom. */
export function keyIntent(key: string, shift: boolean): KeyIntent | undefined {
  if (key === "Tab") return { kind: "tab", step: shift ? -1 : 1 };
  const turn = own(TURN, key);
  if (shift && turn) return { kind: "orbit", dTheta: turn[0], dPhi: turn[1] };
  const focus = own(FOCUS, key);
  if (focus !== undefined) return { kind: "focus", step: focus };
  const zoom = own(ZOOM, key);
  if (zoom !== undefined) return { kind: "zoom", factor: zoom };
  return own(ACTION, key);
}
