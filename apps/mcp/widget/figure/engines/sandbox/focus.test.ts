// @vitest-environment jsdom
import { expect, it } from "vitest";
import { preserveFocus } from "./focus.js";

it("preserves focus across a parameter redraw using the stable control id", () => {
  document.body.innerHTML = '<button id="handle">Old</button>';
  document.getElementById("handle")?.focus();
  const old = document.activeElement;
  preserveFocus(document, () => {
    document.body.innerHTML = '<button id="handle">New</button>';
  });
  expect(document.activeElement?.id).toBe("handle");
  expect(document.activeElement).not.toBe(old);
});

it("respects an intentional focus move and a removed target", () => {
  document.body.innerHTML = '<button id="old">Old</button><button id="other">Other</button>';
  document.getElementById("old")?.focus();
  preserveFocus(document, () => {
    document.getElementById("other")?.focus();
  });
  expect(document.activeElement?.id).toBe("other");
  preserveFocus(document, () => {
    document.body.replaceChildren();
  });
  expect(document.activeElement).toBe(document.body);
});
