import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { SceneSpec } from "../../session/contracts";
import { FUNCTION_CURVE_SPEC } from "./__fixtures__/functionCurve";
import { RIEMANN_SUM_SPEC } from "./__fixtures__/riemannSum";
import { SceneView } from "./SceneView";
import type { SceneViewProps } from "./SceneView";

const MOMENT_ID = "9f1f6a4e-2c3d-4e5f-8a9b-0c1d2e3f4a5b";

function props(spec: SceneSpec, overrides: Partial<SceneViewProps> = {}): SceneViewProps {
  return { momentId: MOMENT_ID, patchSeq: -1, spec, params: {}, ...overrides };
}

describe("SceneView", () => {
  it.each([
    ["function curve", FUNCTION_CURVE_SPEC],
    ["Riemann sum", RIEMANN_SUM_SPEC],
  ])("paints the %s as SVG with alt text for screen readers", async (_name, spec) => {
    const { container } = render(<SceneView {...props(spec)} />);

    const figure = await screen.findByRole("img");
    expect(figure.tagName.toLowerCase()).toBe("svg");
    expect(figure.getAttribute("aria-label")).toMatch(/\S{3,}/);
    expect(container.querySelector("desc")?.textContent).toBe(figure.getAttribute("aria-label"));
    expect(container.querySelectorAll("path, polyline, rect").length).toBeGreaterThan(0);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("updates the existing DOM when a patch changes the spec, without remounting", async () => {
    const { rerender } = render(<SceneView {...props(FUNCTION_CURVE_SPEC)} />);
    const svg = await screen.findByRole("img");
    const axes = svg.querySelector("[data-id='ax'], [data-primitive='axes']");
    const label = svg.textContent;

    const patched: SceneSpec = {
      ...FUNCTION_CURVE_SPEC,
      primitives: FUNCTION_CURVE_SPEC.primitives.map((p) =>
        p.id === "fx" ? { ...p, label: "g(x₀)" } : p,
      ),
    };
    rerender(<SceneView {...props(patched, { patchSeq: 0 })} />);

    await waitFor(() => {
      expect(svg.textContent).toContain("g(x₀)");
    });
    expect(screen.getByRole("img")).toBe(svg);
    expect(svg.querySelector("[data-id='ax'], [data-primitive='axes']")).toBe(axes);
    expect(svg.textContent).not.toBe(label);
  });
});

describe("SceneView control and degradation", () => {
  it("reports slider moves and shows the control value", async () => {
    const onParamChange = vi.fn();
    render(<SceneView {...props(RIEMANN_SUM_SPEC, { onParamChange })} />);

    const slider = screen.getByLabelText("rectangles");
    expect(slider).toHaveValue("1");
    fireEvent.change(slider, { target: { value: "8" } });

    expect(onParamChange).toHaveBeenCalledWith("n", 8);
    await screen.findByRole("img");
  });

  it("re-renders with the given params", async () => {
    const { rerender } = render(<SceneView {...props(RIEMANN_SUM_SPEC, { params: { n: 2 } })} />);
    const before = (await screen.findByRole("img")).getAttribute("aria-label");
    rerender(<SceneView {...props(RIEMANN_SUM_SPEC, { params: { n: 32 } })} />);
    await waitFor(() => {
      expect(screen.getByRole("img").getAttribute("aria-label")).not.toBe(before);
    });
  });

  it("says so when the figure had to be degraded (ADR-028)", async () => {
    const broken = { ...FUNCTION_CURVE_SPEC, model: { ...FUNCTION_CURVE_SPEC.model, expr: "((" } };
    render(<SceneView {...props(broken)} />);

    expect(await screen.findByRole("status")).toHaveTextContent(/figure unavailable/);
    expect(screen.getByRole("img")).toBeInTheDocument();
  });

  it("sizes the figure from the container through ResizeObserver", async () => {
    let notify: ResizeObserverCallback = () => undefined;
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: ResizeObserverCallback) {
          notify = callback;
        }
        observe = vi.fn();
        disconnect = vi.fn();
        unobserve = vi.fn();
      },
    );
    render(<SceneView {...props(FUNCTION_CURVE_SPEC)} />);
    expect(await screen.findByRole("img")).toHaveAttribute("viewBox", "0 0 640 400");

    notify([{ contentRect: { width: 320 } } as ResizeObserverEntry], {} as ResizeObserver);
    vi.unstubAllGlobals();

    await waitFor(() => {
      expect(screen.getByRole("img")).toHaveAttribute("viewBox", "0 0 320 200");
    });
  });
});
