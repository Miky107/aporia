// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import type * as Preparation from "./prepare-session.js";
import { FigureShell } from "./shell.js";
import type { FigureStateResult } from "../../src/shared/types.js";
import type { Timers } from "../shared/debounce.js";
import type { HostPort } from "../shared/host.js";
const gate = vi.hoisted(() => ({ blocked: false, release: () => {} }));
vi.mock("./prepare-session.js", async (original) => {
  const actual = await original<typeof Preparation>();
  return {
    ...actual,
    prepareSession: async (options: Parameters<typeof actual.prepareSession>[0]) => {
      if (gate.blocked)
        await new Promise<void>((resolve) => {
          gate.release = resolve;
        });
      return actual.prepareSession(options);
    },
  };
});
function timers(): Timers & { flush(ms: number): void } {
  const jobs = new Map<object, { fn: () => void; ms: number }>();
  return {
    set: (fn, ms) => {
      const id = {};
      jobs.set(id, { fn, ms });
      return id;
    },
    clear: (id) => {
      jobs.delete(id as object);
    },
    flush: (ms) => {
      for (const [id, job] of [...jobs])
        if (job.ms <= ms) {
          jobs.delete(id);
          job.fn();
        }
    },
  };
}
function state(version: number): FigureStateResult {
  return {
    project: "test",
    figure: 1,
    version,
    title: "Figure",
    state: "exploring",
    trail: [],
    added: [],
    display: "inline",
    localization: { locale: "en" },
    set: { p: 1 },
    spec: {
      version: "2",
      model: {
        kind: "custom",
        domain: [0, 10],
        params: { p: { init: 1, range: [0, 10], step: 1 } },
        checks: [{ invariant: "1 == 1" }],
      },
      primitives: [
        {
          id: "axes",
          type: "axes",
          x: { range: [0, 10], label: "Position" },
          y: { range: [0, 2], label: "Value" },
        },
        { id: "point", type: "point", on: "axes", at: { x: "$p", y: 1 }, label: "Point" },
      ],
      interaction: [
        { id: "position", kind: "slider", sets: "p", range: [0, 10], step: 1, label: "Position" },
      ],
    },
  };
}
function change(value: number): void {
  const input = document.querySelector<HTMLInputElement>('input[type="range"]');
  if (!input) throw new Error("missing quantity control");
  input.value = String(value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}
afterEach(() => {
  gate.blocked = false;
  document.body.replaceChildren();
});
it("publishes and saves a quantity changed while the next version is preparing", async () => {
  const clock = timers(),
    callTool = vi.fn<HostPort["callTool"]>(() => Promise.resolve({})),
    diag = vi.fn();
  const shell = new FigureShell({
    doc: document,
    reducedMotion: true,
    timers: clock,
    diag,
    port: {
      callTool,
      context: () => undefined,
      updateContext: () => Promise.resolve(),
      readResource: () => Promise.resolve(undefined),
      requestDisplay: (mode) => Promise.resolve(mode),
    },
  });
  try {
    shell.result({ structuredContent: state(1) });
    await vi.waitFor(
      () => {
        expect(diag).toHaveBeenCalledWith("render-ok", "test:1:1");
      },
      { timeout: 8000 },
    );
    change(2);
    clock.flush(600);
    gate.blocked = true;
    shell.result({ structuredContent: state(2) });
    change(3);
    document.querySelector<HTMLInputElement>('input[type="range"]')?.focus();
    gate.release();
    await vi.waitFor(
      () => {
        expect(diag).toHaveBeenCalledWith("render-ok", "test:1:2");
      },
      { timeout: 8000 },
    );
    expect(document.querySelector<HTMLInputElement>('input[type="range"]')?.value).toBe("3");
    expect(document.activeElement?.getAttribute("data-control-focus")).toBe("position:value");
    clock.flush(600);
    const writes = callTool.mock.calls.filter(
      ([, args]) => args["version"] === 2 && args["readoutState"] !== undefined,
    );
    expect(writes.at(-1)?.[1]).toMatchObject({
      version: 2,
      readoutState: { params: { p: 3 } },
      trail: [
        { control: "p", value: 2 },
        { control: "p", value: 3 },
      ],
    });
  } finally {
    shell.teardown();
  }
});
