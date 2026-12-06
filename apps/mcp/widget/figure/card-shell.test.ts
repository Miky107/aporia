// @vitest-environment jsdom
// Decision 004: the newest card of a figure is live and earlier cards are history. A remounted old card draws its own
// result, learns on its first read that another card is live, and then shows the notice and stops reading.
import { expect, it, vi } from "vitest";
import * as stage from "@aporia/scene-stage";
import type { FigureStateResult } from "../../src/shared/types.js";
import type { HostPort } from "../shared/host.js";
import { loadStage } from "./engines/chunks.js";
import { FigureShell } from "./shell.js";
vi.mock("./engines/chunks.js", () => ({ loadStage: vi.fn() }));

const spec = {
  version: "2",
  model: { kind: "custom", params: { p: { init: 10, range: [0, 100], step: 1 } }, checks: [] },
  primitives: [
    {
      id: "s",
      type: "stage",
      composition: { nodes: [{ id: "mark", kind: "circle", x: "$p", y: 50, label: "Position" }] },
    },
  ],
};
const state = (over: Partial<FigureStateResult> = {}): FigureStateResult => ({
  project: "cards",
  figure: 1,
  version: 1,
  card: "old",
  title: "A moving mark",
  state: "exploring",
  trail: [],
  added: [],
  display: "inline",
  localization: { locale: "en" },
  rev: 1,
  spec,
  ...over,
});
const port = (reply: () => unknown, calls: unknown[] = []): HostPort => ({
  context: () => undefined,
  callTool: (name, args) => {
    calls.push([name, args]);
    return Promise.resolve({ structuredContent: reply() });
  },
  updateContext: () => Promise.resolve(),
  readResource: () => Promise.resolve(undefined),
  requestDisplay: (mode) => Promise.resolve(mode),
});
const notices = (): string => document.querySelector(".notices")?.textContent ?? "";

it("keeps drawing its own result and says the figure continues below once a newer card is live", async () => {
  vi.mocked(loadStage).mockResolvedValue({ stage });
  const diag = vi.fn(),
    calls: unknown[] = [];
  const view = new FigureShell({
    doc: document,
    reducedMotion: true,
    diag,
    port: port(() => state({ card: "new", version: 2, rev: 4 }), calls),
  });
  try {
    view.result({ structuredContent: state() });
    await vi.waitFor(() => {
      expect(diag).toHaveBeenCalledWith("render-ok", "cards:1:1");
    });
    window.dispatchEvent(new Event("focus"));
    await vi.waitFor(() => {
      expect(notices()).toContain("This figure continues below.");
    });
    expect(diag.mock.calls.filter(([event]) => event === "render-ok")).toHaveLength(1);
    window.dispatchEvent(new Event("focus"));
    await Promise.resolve();
    expect(calls).toHaveLength(1);
  } finally {
    view.teardown();
  }
});

it("never reads another figure when the host handed over nothing", async () => {
  const calls: unknown[] = [];
  const view = new FigureShell({
    doc: document,
    reducedMotion: true,
    port: port(() => state(), calls),
  });
  try {
    await view.resume({}, "no-result");
    await view.resume({ project: "cards" }, "tool-input");
    expect(calls).toEqual([]);
    expect(document.body.textContent).toContain("The figure could not be shown.");
  } finally {
    view.teardown();
  }
});

it("draws a recovered card at its own version and marks it superseded when another card is live", async () => {
  vi.mocked(loadStage).mockResolvedValue({ stage });
  const diag = vi.fn(),
    calls: unknown[] = [];
  const view = new FigureShell({
    doc: document,
    reducedMotion: true,
    diag,
    port: port(() => state({ card: "new", version: 1, rev: 4 }), calls),
  });
  try {
    await view.resume({ project: "cards", figure: 1, version: 1, card: "old" }, "fetch");
    await vi.waitFor(() => {
      expect(notices()).toContain("This figure continues below.");
    });
    expect(calls).toEqual([
      ["figure_state", { project: "cards", figure: 1, version: 1, card: "old" }],
    ]);
  } finally {
    view.teardown();
  }
});
