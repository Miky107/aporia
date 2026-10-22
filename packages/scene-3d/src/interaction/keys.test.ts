import { expect, test } from "vitest";
import { KEY_TURN, KEY_ZOOM, keyIntent } from "./keys.js";

test("plain arrows and page keys move focus in both directions", () => {
  expect(keyIntent("ArrowRight", false)).toEqual({ kind: "focus", step: 1 });
  expect(keyIntent("ArrowDown", false)).toEqual({ kind: "focus", step: 1 });
  expect(keyIntent("ArrowLeft", false)).toEqual({ kind: "focus", step: -1 });
  expect(keyIntent("PageUp", false)).toEqual({ kind: "focus", step: -1 });
  expect(keyIntent("PageDown", false)).toEqual({ kind: "focus", step: 1 });
});

test("Shift with an arrow orbits by one key turn, and Shift with a page key still moves focus", () => {
  expect(keyIntent("ArrowLeft", true)).toEqual({ kind: "orbit", dTheta: -KEY_TURN, dPhi: 0 });
  expect(keyIntent("ArrowDown", true)).toEqual({ kind: "orbit", dTheta: 0, dPhi: KEY_TURN });
  expect(keyIntent("PageDown", true)).toEqual({ kind: "focus", step: 1 });
});

test("Tab steps focus forward, or backward with Shift", () => {
  expect(keyIntent("Tab", false)).toEqual({ kind: "tab", step: 1 });
  expect(keyIntent("Tab", true)).toEqual({ kind: "tab", step: -1 });
});

test("plus, equals and minus zoom", () => {
  expect(keyIntent("+", false)).toEqual({ kind: "zoom", factor: KEY_ZOOM });
  expect(keyIntent("=", false)).toEqual({ kind: "zoom", factor: KEY_ZOOM });
  expect(keyIntent("-", false)).toEqual({ kind: "zoom", factor: 1 / KEY_ZOOM });
});

test("Enter and Space select, Escape clears, Home and 0 reset", () => {
  expect(keyIntent("Enter", false)).toEqual({ kind: "select" });
  expect(keyIntent(" ", false)).toEqual({ kind: "select" });
  expect(keyIntent("Escape", false)).toEqual({ kind: "clear" });
  expect(keyIntent("Home", false)).toEqual({ kind: "reset" });
  expect(keyIntent("0", false)).toEqual({ kind: "reset" });
});

test("unbound keys, including prototype names, have no intent", () => {
  expect(keyIntent("a", false)).toBeUndefined();
  expect(keyIntent("constructor", true)).toBeUndefined();
  expect(keyIntent("toString", false)).toBeUndefined();
});
