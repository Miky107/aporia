// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { controlsView } from "./controls.js";
import { textFor } from "../../shared/i18n.js";
import type { SceneControl } from "@aporia/scene-runtime";
import { preserveFigureFocus } from "./focus-continuity.js";
afterEach(() => {
  document.body.replaceChildren();
});
it("restores the same scoped object after replacement without moving focus to another viewport", () => {
  const root = document.createElement("main");
  root.innerHTML =
    '<div data-external="first"><button data-stage-piece="part">A</button></div><div data-external="second"><button data-stage-piece="part">B</button></div>';
  document.body.append(root);
  root.querySelectorAll<HTMLButtonElement>("button")[1]?.focus();
  const restore = preserveFigureFocus(root),
    html = root.innerHTML;
  root.innerHTML = html;
  restore();
  expect(document.activeElement?.textContent).toBe("B");
});
it("does not steal outside focus or focus hidden, disabled or incompatible content", () => {
  const root = document.createElement("main"),
    outside = document.createElement("button");
  document.body.append(root, outside);
  root.innerHTML = '<button data-control-focus="p:value">Quantity</button>';
  outside.focus();
  const untouched = preserveFigureFocus(root);
  root.replaceChildren(...Array.from(root.childNodes, (node) => node.cloneNode(true)));
  untouched();
  expect(document.activeElement).toBe(outside);
  for (const attr of ["hidden", "inert", "disabled"]) {
    root.querySelector<HTMLButtonElement>("button")?.focus();
    const restore = preserveFigureFocus(root);
    root.innerHTML = `<button data-control-focus="p:value" ${attr}>Quantity</button>`;
    restore();
    expect(document.activeElement).not.toBe(root.querySelector("button"));
    root.innerHTML = '<button data-control-focus="p:value">Quantity</button>';
  }
  root.querySelector<HTMLButtonElement>("button")?.focus();
  const restore = preserveFigureFocus(root, false);
  root.replaceChildren(...Array.from(root.childNodes, (node) => node.cloneNode(true)));
  restore();
  expect(document.activeElement).toBe(document.body);
});
it("reopens the precision disclosure for the same focused quantity", () => {
  const root = document.createElement("main");
  root.innerHTML =
    '<details open><summary>Precision</summary><input data-control-focus="p:value" type="number" /></details>';
  document.body.append(root);
  root.querySelector<HTMLInputElement>("input")?.focus();
  const restore = preserveFigureFocus(root);
  root.innerHTML = root.innerHTML.replace(' open=""', "");
  restore();
  expect(root.querySelector("details")?.open).toBe(true);
  expect(document.activeElement).toBe(root.querySelector("input"));
});

it("distinguishes controls for the same parameter by their stable declared identity", () => {
  const root = document.createElement("main");
  document.body.append(root);
  const options = {
    text: textFor({ locale: "en" }),
    reducedMotion: true,
    onInput: () => {},
    onSettle: () => {},
  };
  const controls: SceneControl[] = [
    {
      id: "wide",
      param: "p",
      label: "Wide",
      kind: "slider",
      min: 0,
      max: 100,
      step: 1,
      init: 1,
      values: [],
      playable: false,
    },
    {
      id: "fine",
      param: "p",
      label: "Fine",
      kind: "slider",
      min: 0,
      max: 10,
      step: 1,
      init: 1,
      values: [],
      playable: false,
    },
  ];
  const first = controlsView(controls, options);
  root.append(first.el);
  first.setAvailable(true);
  root.querySelector<HTMLInputElement>('[aria-label="Fine"]')?.focus();
  const restore = preserveFigureFocus(root),
    next = controlsView(controls, options);
  root.replaceChildren(next.el);
  first.dispose();
  next.setAvailable(true);
  restore();
  expect(document.activeElement?.getAttribute("aria-label")).toBe("Fine");
  next.dispose();
});
