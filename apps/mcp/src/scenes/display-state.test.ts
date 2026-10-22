import { describe, expect, it } from "vitest";
import { paramsOf, probeParamOf, setProblems } from "./display-state.js";

const spec = {
  model: {
    params: {
      angle: { init: 20, range: [0, 60], step: 5 },
      load: { init: 1 },
    },
  },
  question: {
    text: "Higher or lower?",
    probe: { readout: "rise", param: "angle", from: 20, to: 40 },
  },
};

describe("paramsOf and probeParamOf", () => {
  it("read the model's params with their ranges and the param the probe varies", () => {
    expect([...paramsOf(spec).values()]).toEqual([
      { name: "angle", min: 0, max: 60 },
      { name: "load" },
    ]);
    expect(paramsOf({})).toEqual(new Map());
    expect(probeParamOf(spec)).toBe("angle");
    expect(probeParamOf({ question: { text: "Why?" } })).toBeUndefined();
  });
});

describe("setProblems", () => {
  it("accepts known params inside their range", () => {
    expect(setProblems(spec, { load: 3 }, false)).toEqual([]);
    expect(setProblems(spec, { angle: 40, load: 2 }, true)).toEqual([]);
  });

  it("refuses the probe's param while the figure is not revealed, with the way forward", () => {
    const [problem] = setProblems(spec, { angle: 40 }, false);
    expect(problem).toContain("give the answer away");
    expect(problem).toContain("aporia_record");
  });

  it("refuses unknown params and values outside the range", () => {
    expect(setProblems(spec, { speed: 1 }, true)[0]).toContain('no param "speed"');
    expect(setProblems(spec, { angle: 90 }, true)[0]).toContain(
      "outside the param's range [0, 60]",
    );
  });
});
