import { expect, it } from "vitest";
import { samplePresentation } from "./playback-sample.js";
it("samples an arbitrary instant without timers or prior playback and reconstructs both endpoints", () => {
  const presentation = {
    initial: "a",
    states: { a: { part: { x: 0 } }, b: { part: { x: 10 } } },
    transitions: [
      {
        from: "a",
        to: "b",
        clips: {
          kind: "tween" as const,
          target: "part",
          property: "x",
          from: 0,
          to: 10,
          duration: 1000,
          easing: "linear" as const,
        },
      },
    ],
  };
  expect(samplePresentation(presentation, {})).toEqual({ part: { x: 0 } });
  expect(samplePresentation(presentation, {}, { from: "a", to: "b", progress: 0.5 })).toEqual({
    part: { x: 5 },
  });
  expect(samplePresentation(presentation, {}, { from: "a", to: "b", progress: 1 })).toEqual({
    part: { x: 10 },
  });
  expect(samplePresentation(presentation, {}, { from: "a", to: "b", progress: 0 })).toEqual({
    part: { x: 0 },
  });
});
