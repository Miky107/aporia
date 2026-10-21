import { afterEach, describe, expect, it, vi } from "vitest";

import { parseSandboxMessage } from "./rpc";
import { SANDBOX_SDK } from "./sandboxSdk";
import { decideView, degradedIn, drawnIn, isBlank, richer } from "./swap";
import type { Drawn } from "./swap";

const fast: Drawn = { shapes: 12, texts: 4 };

describe("richer", () => {
  it("needs at least as much of both and more of one", () => {
    expect(richer({ shapes: 13, texts: 4 }, fast)).toBe(true);
    expect(richer({ shapes: 12, texts: 5 }, fast)).toBe(true);
    expect(richer({ shapes: 30, texts: 9 }, fast)).toBe(true);
  });

  it("is not satisfied by equal figures or by one that gives something up", () => {
    expect(richer(fast, fast)).toBe(false);
    expect(richer({ shapes: 40, texts: 3 }, fast)).toBe(false);
    expect(richer({ shapes: 11, texts: 9 }, fast)).toBe(false);
  });

  it("never beats a fast scene that painted nothing measurable", () => {
    expect(richer({ shapes: 50, texts: 9 }, { shapes: 0, texts: 0 })).toBe(false);
    expect(isBlank({ shapes: 0, texts: 0 })).toBe(true);
    expect(isBlank({ shapes: 0, texts: 1 })).toBe(false);
  });
});

describe("decideView", () => {
  it("replaces a degraded fast scene with whatever the slow figure drew", () => {
    expect(
      decideView({
        fast: { shapes: 0, texts: 0 },
        fastDegraded: true,
        slow: { shapes: 3, texts: 1 },
      }),
    ).toBe("slow");
    expect(decideView({ fast, fastDegraded: true, slow: { shapes: 1, texts: 0 } })).toBe("slow");
    expect(decideView({ fast, fastDegraded: true, slow: undefined })).toBe("slow");
  });

  it("replaces a sound fast scene only with a strictly richer slow figure", () => {
    expect(decideView({ fast, fastDegraded: false, slow: { shapes: 20, texts: 6 } })).toBe("slow");
  });

  it("otherwise offers the slow figure as an alternate view, never replacing the fast scene", () => {
    expect(decideView({ fast, fastDegraded: false, slow: fast })).toBe("offer");
    expect(decideView({ fast, fastDegraded: false, slow: { shapes: 5, texts: 1 } })).toBe("offer");
    expect(decideView({ fast, fastDegraded: false, slow: undefined })).toBe("offer");
  });
});

function paint(markup: string): HTMLElement {
  const root = document.createElement("div");
  root.innerHTML = markup;
  return root;
}

const SVG = `<svg viewBox="0 0 100 100">
  <title>A figure</title><desc>Described</desc>
  <defs><clipPath id="c"><rect width="10" height="10"/></clipPath><linearGradient id="g"/></defs>
  <circle r="4"/><path d="M0 0L9 9"/><rect width="5" height="5"/><line x1="0" y1="0" x2="1" y2="1"/>
  <text>Piston</text><text>Cámara</text><text>12.5</text><text></text>
</svg>`;

describe("drawnIn", () => {
  it("counts painted shapes and texts that name something", () => {
    expect(drawnIn(paint(SVG))).toEqual({ shapes: 4, texts: 2 });
    expect(drawnIn(paint("<p>nothing drawn</p>"))).toEqual({ shapes: 0, texts: 0 });
  });

  it("sees a degradation notice by its rung", () => {
    expect(degradedIn(paint('<p data-rung="table">figure unavailable</p>'))).toBe(true);
    expect(degradedIn(paint(SVG))).toBe(false);
  });
});

interface Tally {
  shapes: number;
  texts: number;
}
type SandboxLib = {
  drawn: (root: Element, tally: Tally) => Drawn;
  newTally: () => Tally;
  makeSdk: (
    theme: Record<string, string>,
    reduced: boolean,
    tally: Tally,
  ) => {
    canvas: (root: Element, w: number, h: number) => Record<string, (...a: unknown[]) => void>;
  };
};
// eslint-disable-next-line @typescript-eslint/no-implied-eval -- the library is a script string that runs in the frame; the test runs it the same way.
const load = new Function(
  `${SANDBOX_SDK}; return { drawn, newTally, makeSdk };`,
) as () => SandboxLib;
const sandbox = load();

afterEach(() => {
  vi.restoreAllMocks();
});

describe("what the sandbox reports", () => {
  it("counts exactly what the app counts for the same drawing", () => {
    const root = paint(SVG);
    expect(sandbox.drawn(root, sandbox.newTally())).toEqual(drawnIn(root));
  });

  it("counts a canvas by its fills, strokes and named texts, over its busiest frame", () => {
    const ctx = {
      scale: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      fillText: vi.fn(),
      clearRect: vi.fn(),
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as never);
    const tally = sandbox.newTally();
    const g = sandbox
      .makeSdk({ ink: "#111" }, true, tally)
      .canvas(document.createElement("div"), 100, 50) as Record<string, (...a: unknown[]) => void>;
    g["fill"]?.();
    g["stroke"]?.();
    g["fillText"]?.("Piston", 1, 2);
    g["fillText"]?.("12", 1, 2);
    g["clearRect"]?.(0, 0, 100, 50);
    g["fill"]?.();
    expect(ctx.fill).toHaveBeenCalledTimes(2);
    expect(sandbox.drawn(document.createElement("div"), tally)).toEqual({ shapes: 2, texts: 1 });
  });
});

describe("the sandbox's answer", () => {
  const reply = (drawn: unknown) =>
    parseSandboxMessage({ jsonrpc: "2.0", id: 1, result: { ok: true, drawn } });

  it("carries what the figure painted", () => {
    expect(reply({ shapes: 7, texts: 3 })).toEqual({
      kind: "result",
      id: 1,
      drawn: { shapes: 7, texts: 3 },
    });
  });

  it("bounds the counts and drops a report that is not two counts", () => {
    expect(reply({ shapes: 9e9, texts: 1.9 })).toEqual({
      kind: "result",
      id: 1,
      drawn: { shapes: 100000, texts: 1 },
    });
    for (const bad of [
      { shapes: -1, texts: 0 },
      { shapes: "7", texts: 0 },
      { shapes: 7 },
      [],
      null,
      3,
    ]) {
      expect(reply(bad)).toEqual({ kind: "result", id: 1 });
    }
  });
});
