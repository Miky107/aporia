import { expect, it, vi } from "vitest";
import { ShownFlow } from "./shown-flow.js";
import { INITIAL, reduce, showOf, type FigureModel } from "./state/machine.js";
import type { FigureSession } from "./session.js";
import type { ShellHost } from "./shell-host.js";
import type { FigureViewState, ShowMeta } from "../../src/shared/types.js";
import type { SelectionFlow } from "./selection.js";
const meta = (presentation: string, extra: Partial<ShowMeta> = {}): ShowMeta => ({
  project: "p",
  figure: 1,
  version: 1,
  spec: {},
  state: "exploring",
  trail: [],
  added: [],
  display: "inline",
  localization: { locale: "en" },
  presentation,
  ...extra,
});
it("retains model, quantities and view after preparation rejects, then accepts a correction", () => {
  const initial = meta("a", { state: "question" }),
    params = { p: 2 },
    changed = vi.fn(),
    focus = vi.fn(),
    commit = vi.fn(),
    reveal = vi.fn();
  let model = modelOf(initial),
    view: FigureViewState = { selection: ["dot"] };
  const preparePresentation = vi.fn((): (() => void) => {
    throw new Error("Invalid transition");
  });
  const session = {
    scene: { instance: { params } },
    setParams: (next: object) => {
      Object.assign(params, next);
    },
    reveal,
    focus,
    preparePresentation,
    restoreView: vi.fn(),
  } as unknown as FigureSession;
  const host = {
    model: () => model,
    session: () => session,
    layout: () => ({ stage: { markSelected: vi.fn() } }),
  } as unknown as ShellHost;
  const flow = new ShownFlow(host, {
    controls: () => undefined,
    view: () => view,
    setView: (next) => {
      view = next;
    },
    selection: {} as SelectionFlow,
    changed,
  });
  flow.reset(initial);
  const next = modelOf(meta("b", { set: { p: 9 }, focus: ["dot"], transition: "animate" }));
  const replace = (value: FigureModel) => {
    model = value;
  };
  expect(flow.refresh(next, replace)).toBe("Invalid transition");
  expect(model.meta?.presentation).toBe("a");
  expect(params.p).toBe(2);
  expect(view.selection).toEqual(["dot"]);
  expect(reveal).not.toHaveBeenCalled();
  expect(focus).not.toHaveBeenCalled();
  expect(changed).not.toHaveBeenCalled();
  preparePresentation.mockImplementation(() => commit);
  expect(flow.refresh(next, replace)).toBeUndefined();
  expect(reveal).toHaveBeenCalledWith("exploring");
  expect(model.meta?.presentation).toBe("b");
  expect(params.p).toBe(9);
  expect(commit).toHaveBeenCalledOnce();
});

function modelOf(value: ShowMeta): FigureModel {
  return reduce(INITIAL, showOf({ ...value, title: "Figure" }));
}
it("applies a returned presentation when polling skipped its intermediate state", () => {
  const initial = meta("a", { presentationRevision: 1 }),
    commit = vi.fn();
  let model = modelOf(initial),
    view: FigureViewState = { parameters: ["p"] };
  const session = {
    scene: { instance: { params: { p: 1 } } },
    setParams: vi.fn(),
    preparePresentation: vi.fn(() => commit),
    reveal: vi.fn(),
    focus: vi.fn(),
    restoreView: vi.fn(),
  } as unknown as FigureSession;
  const host = {
    model: () => model,
    session: () => session,
    layout: () => ({ stage: { markSelected: vi.fn() } }),
  } as unknown as ShellHost;
  const flow = new ShownFlow(host, {
    controls: () => undefined,
    view: () => view,
    setView: (next) => {
      view = next;
    },
    selection: {} as SelectionFlow,
    changed: vi.fn(),
  });
  flow.reset(initial);
  const next = modelOf(meta("a", { presentationRevision: 3 }));
  expect(
    flow.refresh(next, (value) => {
      model = value;
    }),
  ).toBeUndefined();
  expect(commit).toHaveBeenCalledOnce();
  expect(view.parameters).toEqual([]);
});
