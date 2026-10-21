import { describe, expect, it } from "vitest";
import { layeredSystem } from "./layers.js";

describe("layeredSystem", () => {
  it("orders prefix, instructions and stable as cache breakpoints, and state as volatile", () => {
    expect(layeredSystem({ prefix: "A", instructions: "B", stable: "C", state: "D" })).toEqual([
      { text: "A", cache: true },
      { text: "B", cache: true },
      { text: "C", cache: true },
      { text: "D", cache: false },
    ]);
  });

  it("folds the schema instruction into the instructions layer, so it is cached with them", () => {
    expect(layeredSystem({ instructions: "B" }, "SCHEMA")).toEqual([
      { text: "B\n\nSCHEMA", cache: true },
    ]);
  });

  it("emits no block for an empty layer, so a breakpoint never lands on an empty string", () => {
    expect(layeredSystem({ prefix: "", instructions: "", state: "D" })).toEqual([
      { text: "D", cache: false },
    ]);
    expect(layeredSystem({ instructions: "", stable: "C" }, "SCHEMA")).toEqual([
      { text: "SCHEMA", cache: true },
      { text: "C", cache: true },
    ]);
  });
});
