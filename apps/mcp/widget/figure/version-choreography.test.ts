// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import * as stage from "@aporia/scene-stage";
import { FigureShell } from "./shell.js";
import { loadStage } from "./engines/chunks.js";
import type { FigureStateResult } from "../../src/shared/types.js";
vi.mock("./engines/chunks.js", () => ({ loadStage: vi.fn() }));
function clock() {
  let now = 0;
  const pending = new Set<() => void>();
  return {
    now: () => now,
    request: (cb: () => void) => {
      pending.add(cb);
      return cb;
    },
    cancel: (id: unknown) => {
      pending.delete(id as () => void);
    },
    step: (ms: number) => {
      now += ms;
      const jobs = [...pending];
      pending.clear();
      jobs.forEach((cb) => {
        cb();
      });
    },
  };
}
function state(
  version: number,
  presentation: string,
  transition: "cut" | "animate" = "animate",
): FigureStateResult {
  return {
    project: "generic-motion-test",
    figure: 1,
    version,
    title: "Linked marks",
    state: "exploring",
    trail: [],
    added: [],
    display: "inline",
    localization: { locale: "en" },
    presentation,
    transition,
    spec: {
      version: "2",
      model: { kind: "custom", domain: [0, 1], params: {}, checks: [{ invariant: "1 == 1" }] },
      primitives: [
        {
          id: "s",
          type: "stage",
          caption: "A mark moves",
          composition: { nodes: [{ id: "mark", kind: "circle", x: 10, y: 50 }] },
        },
      ],
      presentation: {
        initial: "a",
        states: {
          a: {},
          b: { objects: { "s.mark": { x: 110 } } },
          c: { objects: { "s.mark": { x: 210 } } },
        },
      },
    },
  };
}
function shell(diag: ReturnType<typeof vi.fn>) {
  return new FigureShell({
    doc: document,
    reducedMotion: false,
    diag,
    port: {
      callTool: () => Promise.resolve({}),
      context: () => undefined,
      updateContext: () => Promise.resolve(),
      readResource: () => Promise.resolve(undefined),
      requestDisplay: (mode) => Promise.resolve(mode),
    },
  });
}
function x(): number {
  const transform = document.querySelector('[data-stage-node="mark"]')?.getAttribute("transform");
  return Number(transform?.split(" ")[4]);
}
it("continues an interrupted presentation when a newer figure version arrives while open", async () => {
  const c = clock(),
    diag = vi.fn();
  vi.mocked(loadStage).mockResolvedValue({
    stage: {
      ...stage,
      mountStage: (host, input, options) => stage.mountStage(host, input, { ...options, clock: c }),
    },
  });
  const view = shell(diag);
  try {
    view.result({ structuredContent: state(1, "a") });
    await vi.waitFor(() => {
      expect(diag).toHaveBeenCalledWith("render-ok", "generic-motion-test:1:1");
    });
    expect(
      document.querySelector('[data-stage-node="mark"]'),
      document.body.innerHTML,
    ).not.toBeNull();
    expect(x()).toBe(10);
    view.result({ structuredContent: state(1, "b") });
    c.step(325);
    expect(x()).toBeCloseTo(60);
    view.result({ structuredContent: state(2, "c") });
    await vi.waitFor(() => {
      expect(diag).toHaveBeenCalledWith("render-ok", "generic-motion-test:1:2");
    });
    expect(x()).toBeCloseTo(60);
    c.step(325);
    expect(x()).toBeCloseTo(135);
    c.step(325);
    expect(x()).toBe(210);
    view.result({ structuredContent: state(3, "a", "cut") });
    await vi.waitFor(() => {
      expect(diag).toHaveBeenCalledWith("render-ok", "generic-motion-test:1:3");
    });
    expect(x()).toBe(10);
  } finally {
    view.teardown();
  }
});
