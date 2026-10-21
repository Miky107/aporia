import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SANDBOX_SDK } from "./sandboxSdk";
import { reportSlowGap, SlowLayer, slowParams, themeOf } from "./SlowLayer";

const REF = "7b0d4c3e-5a8f-4e21-9c6d-2f1e0a9b8c7d";
const LAYER = {
  sandboxRef: REF,
  momentId: "m1",
  kind: "svg",
  code: "aporia.register({ load() {} })",
  contract: "model-json-v1",
};

type Sdk = {
  svg: (root: Element, w: number, h: number) => SVGSVGElement;
  el: (tag: string, attrs: Record<string, unknown>, parent?: Element) => Element;
  text: (parent: Element, x: number, y: number, str: string) => Element;
  scale: (d: [number, number], r: [number, number]) => (v: number) => number;
  clamp: (v: number, lo: number, hi: number) => number;
  loop: (fn: (t: number) => void) => () => void;
  color: (name: string) => string;
};
// eslint-disable-next-line @typescript-eslint/no-implied-eval -- the library is a script string that runs in the frame; the test runs it the same way.
const loadSdk = new Function(`${SANDBOX_SDK}; return makeSdk;`) as () => (
  theme: Record<string, string>,
  reduced: boolean,
) => Sdk;
const makeSdk = loadSdk();

const view = (sandboxRef: string | undefined) =>
  render(
    <SlowLayer
      sandboxRef={sandboxRef}
      model={{ kind: "custom" }}
      params={{ k: 1 }}
      width={320}
      height={200}
      reducedMotion
      themeFrom={{ current: document.body }}
    >
      <p>fast scene</p>
    </SlowLayer>,
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("sandbox drawing helpers", () => {
  it("draws SVG with theme colours, maps ranges and runs a loop once under reduced motion", () => {
    const sdk = makeSdk({ ink: "#111", accent: "#0a8" }, true);
    const root = document.createElement("div");
    const svg = sdk.svg(root, 100, 50);
    sdk.el("circle", { r: 4, fill: sdk.color("accent") }, svg);
    expect(sdk.text(svg, 1, 2, "Stroke").getAttribute("fill")).toBe("#111");
    expect(root.querySelector("svg")?.getAttribute("viewBox")).toBe("0 0 100 50");
    expect(root.querySelector("circle")?.getAttribute("fill")).toBe("#0a8");
    expect(sdk.color("unknown")).toBe("#111");
    expect(sdk.scale([0, 10], [0, 100])(2.5)).toBe(25);
    expect(sdk.clamp(5, 0, 3)).toBe(3);
    const seen: number[] = [];
    sdk.loop((t) => seen.push(t));
    expect(seen).toEqual([0]);
  });
});

describe("SlowLayer", () => {
  it("shows only the fast scene when the figure has no slow layer", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const { container } = view(undefined);
    expect(screen.getByText("fast scene")).toBeVisible();
    expect(container.querySelector("iframe")).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("reads the layer's code and hands it to the sandboxed frame, keeping the fast scene meanwhile", async () => {
    const fetchSpy = vi.fn(() =>
      Promise.resolve(new Response(JSON.stringify(LAYER), { status: 200 })),
    );
    vi.stubGlobal("fetch", fetchSpy);
    const { container } = view(REF);
    expect(screen.getByText("fast scene")).toBeVisible();
    await waitFor(() => {
      expect(container.querySelector("iframe")?.getAttribute("srcdoc")).toContain("makeSdk");
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      `/api/v1/sandboxes/${REF}`,
      expect.objectContaining({ method: "GET" }),
    );
    expect(container.querySelector("iframe")?.getAttribute("sandbox")).toBe("allow-scripts");
  });

  it("keeps the fast scene when the layer cannot be read, and reports a failed frame as a gap", async () => {
    const fetchSpy = vi.fn(() => Promise.resolve(new Response(null, { status: 404 })));
    vi.stubGlobal("fetch", fetchSpy);
    const { container } = view(REF);
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalled();
    });
    expect(container.querySelector("iframe")).toBeNull();
    await reportSlowGap(REF, "the slow figure did not draw in time");
    expect(fetchSpy).toHaveBeenLastCalledWith(
      `/api/v1/sandboxes/${REF}/gap`,
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ reason: "the slow figure did not draw in time" }),
      }),
    );
  });

  it("reads every theme colour from the app's tokens", () => {
    document.body.style.setProperty("--color-accent", "#0a8");
    const theme = themeOf(document.body);
    expect(theme.accent).toBe("#0a8");
    expect(Object.keys(theme)).toEqual(["ink", "muted", "accent", "surface", "line", "tension"]);
  });
});

describe("slowParams", () => {
  it("gives the code every declared param at its init, with the learner's values over them", () => {
    const model = {
      params: { F: { init: 0, range: [0, 40] }, N: 20, mu: { init: 0.5 }, label: "x" },
    };
    expect(slowParams(model, { F: 12 })).toEqual({ F: 12, N: 20, mu: 0.5 });
    expect(slowParams(undefined, { k: 1 })).toEqual({ k: 1 });
  });
  it("adds each derived value, computed from the values now, even one that names another", () => {
    const model = {
      params: { F: { init: 0 }, N: 20 },
      derived: { mu: "0.5", f_max: "$mu * $N", grip: "$F <= $f_max" },
    };
    expect(slowParams(model, { F: 12 })).toMatchObject({
      F: 12,
      N: 20,
      mu: 0.5,
      f_max: 10,
      grip: 0,
    });
  });
});
