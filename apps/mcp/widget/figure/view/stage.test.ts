// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { elementsOf, stageView } from "./stage.js";
import { FIGURE_CSS } from "./styles.js";

/** The lever as the runtime draws it: the ghost of the rest pose below the posed parts, the arm turned about its pivot. */
const LEVER = `
<svg>
  <g data-key="lever"><g data-primitive="illustration" data-id="lever"><g transform="matrix(1,0,0,1,0,0)">
    <rect data-ghost="beam" transform="matrix(0.94,-0.34,0.34,0.94,-58.98,45.66)"></rect>
    <polygon data-part="fulcrum"></polygon>
    <g data-part="arm" transform="matrix(0.87,-0.5,0.5,0.87,-81.6,75.45)">
      <rect data-part="beam"></rect><rect data-part="load"></rect>
    </g>
  </g></g></g>
  <g data-key="rise"><text>load rise = 54 cm</text></g>
  <g data-key="map" data-id="map"><g data-key="part:load"></g></g>
</svg>`;

const host = (): HTMLElement => {
  const div = document.createElement("div");
  div.innerHTML = LEVER;
  return div;
};

describe("stage targets", () => {
  it("lights a part of a primitive as drawn now, never its ghost", () => {
    const root = host();
    const [beam] = elementsOf(root, ["lever.beam"]);
    expect(beam?.getAttribute("data-part")).toBe("beam");
    expect(beam?.parentElement?.getAttribute("data-part")).toBe("arm");
    expect(elementsOf(root, ["lever.fulcrum"]).map((n) => n.tagName.toLowerCase())).toEqual([
      "polygon",
    ]);
    expect(elementsOf(root, ["lever.ghost", "lever.missing"])).toEqual([]);
  });

  it("still finds keys and primitive ids, and keyed pieces of other primitives, each once", () => {
    const root = host();
    expect(elementsOf(root, ["rise"]).map((n) => n.getAttribute("data-key"))).toEqual(["rise"]);
    expect(elementsOf(root, ["map.load"]).map((n) => n.getAttribute("data-key"))).toEqual([
      "part:load",
    ]);
    expect(elementsOf(root, ["lever.load", "lever.load"])).toHaveLength(1);
  });
});

describe("named illustration interactions", () => {
  it("does not make a static named part or its container clickable", () => {
    const calls: string[] = [];
    const stage = stageView({
      onTap: (id) => {
        calls.push(id);
      },
      onResize: () => undefined,
    });
    stage.host.innerHTML =
      '<svg><g data-key="drawing" data-primitive="illustration" data-id="drawing"><text data-part="entry" aria-label="Entry">e</text></g></svg>';
    stage.setTappable([]);
    const leaf = stage.host.querySelector("text");
    const drawing = stage.host.querySelector("g");
    if (!leaf || !drawing) throw new Error("Missing static figure");
    leaf.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    drawing.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(calls).toEqual([]);
    expect(leaf.hasAttribute("role")).toBe(false);
    expect(leaf.hasAttribute("tabindex")).toBe(false);
    stage.dispose();
  });
  it("selects the actual named leaf with a scoped identity and keyboard access", () => {
    const calls: string[] = [];
    const stage = stageView({
      onTap: (id) => {
        calls.push(id);
      },
      onResize: () => undefined,
    });
    stage.host.innerHTML =
      '<svg><g data-id="drawing"><text data-part="entry" aria-label="Entry">e</text></g></svg>';
    const leaf = stage.host.querySelector("text");
    if (!leaf) throw new Error("Missing named leaf");
    stage.setTappable(["drawing.entry"]);
    expect(leaf.getAttribute("tabindex")).toBe("0");
    expect(leaf.getAttribute("role")).toBe("button");
    leaf.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    leaf.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" }));
    expect(calls).toEqual(["drawing.entry", "drawing.entry"]);
    stage.setTappable(undefined);
    expect(leaf.hasAttribute("tabindex")).toBe(false);
    stage.dispose();
  });
});

describe("selection appearance", () => {
  it("visibly selects text and shape leaves and clears their emphasis", () => {
    const style = document.createElement("style");
    style.textContent = FIGURE_CSS;
    document.head.append(style);
    const stage = stageView({ onTap: () => undefined, onResize: () => undefined });
    stage.host.innerHTML = `<svg><g data-id="drawing">
      <text data-part="value">e</text><rect data-part="cell" />
      <text data-part="other">f</text>
    </g></svg>`;
    document.body.append(stage.el);
    try {
      const text = stage.host.querySelector("text");
      const rect = stage.host.querySelector("rect");
      const other = stage.host.querySelectorAll("text")[1];
      if (!text || !rect || !other) throw new Error("Missing selection fixture leaves");
      stage.markSelected(["drawing.value", "drawing.cell"]);
      expect(getComputedStyle(text).fill).toBe("var(--scene-accent-text)");
      expect(getComputedStyle(text).textDecoration).not.toBe("underline");
      expect(getComputedStyle(rect).stroke).toBe("var(--scene-accent)");
      expect(getComputedStyle(rect).strokeWidth).toBe("2px");
      expect(getComputedStyle(other).textDecoration).not.toBe("underline");
      stage.markSelected([]);
      expect(getComputedStyle(text).textDecoration).not.toBe("underline");
      expect(getComputedStyle(rect).strokeWidth).not.toBe("2px");
    } finally {
      stage.dispose();
      stage.el.remove();
      style.remove();
    }
  });
});

describe("the figure in words", () => {
  it("is the description of the figure, so a drawing without a labelled svg root still has one", () => {
    const stage = stageView({ onTap: () => undefined, onResize: () => undefined });
    stage.describe("Axes x from 0 to 4. Open question: where does it bend?");
    const text = stage.el.querySelector<HTMLElement>(".sr");
    expect(text?.textContent).toBe("Axes x from 0 to 4. Open question: where does it bend?");
    expect(text?.id).toBeTruthy();
    expect(stage.el.getAttribute("aria-describedby")).toBe(text?.id);
    stage.dispose();
  });
});

describe("scene actions", () => {
  it("exposes a localized icon only when a camera action is available", async () => {
    const { stageView } = await import("./stage.js");
    const stage = stageView({ onTap: () => undefined, onResize: () => undefined });
    let resets = 0;
    stage.setResetView(() => {
      resets += 1;
    }, "Restablecer vista");
    const icon = stage.el.querySelector<HTMLButtonElement>(".scene-reset");
    expect(icon?.hidden).toBe(false);
    expect(icon?.textContent).toBe("");
    expect(icon?.getAttribute("aria-label")).toBe("Restablecer vista");
    icon?.click();
    expect(resets).toBe(1);
    stage.setResetView(undefined, "Reset view");
    expect(icon?.hidden).toBe(true);
    stage.dispose();
  });
});
