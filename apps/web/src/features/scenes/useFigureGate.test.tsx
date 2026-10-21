import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { FUNCTION_CURVE_SPEC } from "../moments/scene/__fixtures__/functionCurve";
import type { SceneSpec } from "../session/contracts";
import type { FigureState } from "../thread/threadScenes";
import { useFigureGate } from "./useFigureGate";

const stateOf = (
  spec: SceneSpec,
  status: "ready" | "drawing" | "unavailable" = "ready",
  key = "m1:0",
): FigureState =>
  ({
    key,
    spec,
    live: true,
    figure: { momentId: "m1", status, spec, reason: null },
  }) as unknown as FigureState;

/** A cycle whose first stage has no label: its raw id would be painted. */
const RAW_ID_SPEC = {
  version: "2",
  model: {
    kind: "graph",
    data: { nodes: [{ id: "left_atrium" }, { id: "b" }, { id: "c" }], links: [] },
    checks: [{ structure: "acyclic" }],
  },
  primitives: [
    {
      type: "graph-nodes",
      id: "loop",
      nodes: [{ id: "left_atrium" }, { id: "b", label: "Ventricle" }, { id: "c", label: "Body" }],
      edges: [
        { from: "left_atrium", to: "b", directed: true },
        { from: "b", to: "c", directed: true },
      ],
    },
  ],
} as unknown as SceneSpec;

describe("useFigureGate", () => {
  it("checks a ready figure and shows it when it is clean", async () => {
    const { result } = renderHook(() => useFigureGate(stateOf(FUNCTION_CURVE_SPEC)));
    expect(result.current).toBe("checking");
    await waitFor(() => {
      expect(result.current).toBe("show");
    });
  });

  it("omits a figure that fails the display gate and logs a structured reason", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { result } = renderHook(() => useFigureGate(stateOf(RAW_ID_SPEC, "ready", "m2:0")));
    await waitFor(() => {
      expect(result.current).toBe("omit");
    });
    expect(warn).toHaveBeenCalledWith(
      "scene.omitted",
      expect.objectContaining({ codes: expect.arrayContaining(["raw_id_label"]) as unknown }),
    );
    warn.mockRestore();
  });

  it("omits an unavailable figure and lets a drawing one show its skeleton", () => {
    expect(
      renderHook(() => useFigureGate(stateOf(FUNCTION_CURVE_SPEC, "unavailable"))).result.current,
    ).toBe("omit");
    expect(
      renderHook(() => useFigureGate(stateOf(FUNCTION_CURVE_SPEC, "drawing"))).result.current,
    ).toBe("show");
  });
});
