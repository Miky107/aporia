// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { elementsOf } from "./stage.js";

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
