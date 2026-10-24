// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { textFor } from "../../shared/i18n.js";
import { INITIAL, type FigureModel } from "../state/machine.js";
import { captionText, captionView } from "./caption.js";
import { noticeLines, noticesView } from "./notices.js";
import { contractReadouts, sceneReadouts } from "./readouts.js";

const TEXT = textFor({ locale: "en-US" });
const model: FigureModel = {
  ...INITIAL,
  phase: "question",
  ref: { project: "p", figure: 3, version: 2 },
  title: "Lever",
};

describe("caption", () => {
  it('reads "Fig. N · title" and nothing else', () => {
    expect(captionText(model, TEXT)).toBe("Fig. 3 · Lever");
    expect(captionText({ ...model, title: "" }, TEXT)).toBe("Fig. 3");
    const view = captionView(TEXT);
    view.render(INITIAL);
    expect(view.el.hidden).toBe(true);
    view.render(model);
    expect(view.el.textContent).toBe("Fig. 3 · Lever");
  });
});

describe("notices", () => {
  it("say only that a newer version exists and why the figure is simpler", () => {
    expect(noticeLines(model, TEXT)).toEqual([]);
    const lines = noticeLines({ ...model, newerVersion: 4, degraded: "no WebGL" }, TEXT);
    expect(lines).toEqual(["There is a newer version (v4).", "Simplified view: no WebGL"]);
    const view = noticesView(TEXT);
    view.render(model);
    expect(view.el.hidden).toBe(true);
    view.render({ ...model, newerVersion: 4 });
    expect(view.el.querySelectorAll(".notice")).toHaveLength(1);
  });
});

describe("readouts", () => {
  it("reads drawn readouts and derived chips for the context, never for a bar", () => {
    const spec = {
      primitives: [{ type: "label-readout", id: "r", label: "rise", unit: "cm" }],
      model: { derived: { area: { expr: "1", label: "area", chip: true } } },
    };
    const rows = sceneReadouts(spec, { r: { value: 4 }, model: { area: 1 } });
    expect(rows.map((r) => r.key)).toContain("r");
    expect(rows[0]).toMatchObject({ label: "rise", value: 4, unit: "cm" });
    const sandbox = contractReadouts([{ key: "t", label: "t", value: 1, provenance: "code" }]);
    expect(sandbox[0]?.provenance).toBe("computed");
  });
});

it("clears native fallback notices when the current layout recovers", () => {
  const view = noticesView(TEXT);
  const model = { phase: "exploring" as const, title: "", trail: [] };
  view.render(model, "table fallback");
  expect(view.el.textContent).toContain("table fallback");
  view.render(model);
  expect(view.el.hidden).toBe(true);
  view.render({ ...model, degraded: "no WebGL" });
  expect(view.el.textContent).toContain("no WebGL");
});
