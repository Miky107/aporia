import { describe, expect, it } from "vitest";
import type { Frame } from "../loop/frame.js";
import { sceneRequest } from "../loop/inputs.js";
import { EMPTY_THREAD } from "../ports/memory-context.js";

const frame = { state: EMPTY_THREAD("th"), anchor: undefined } as unknown as Frame;

describe("sceneRequest", () => {
  it("carries the template the plan named, so the fast path can expand it", () => {
    const template = { id: "function-curve", params: { expr: "x^2", a: 0, b: 2 } };
    const request = sceneRequest(
      frame,
      { action: "new", kind: "function", intent: "a parabola", template },
      { representation: "plot" },
    );
    expect(request.template).toEqual(template);
  });

  it("leaves the request without a template when the plan names none", () => {
    const request = sceneRequest(
      frame,
      { action: "new", kind: "function", intent: "a parabola" },
      {},
    );
    expect(request).not.toHaveProperty("template");
  });
});
