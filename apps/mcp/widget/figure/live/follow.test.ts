// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import type { FigureStateResult, ShowMeta } from "../../../src/shared/types.js";
import type { HostPort } from "../../shared/host.js";
import { INITIAL, reduce, showOf, type FigureModel } from "../state/machine.js";
import { LiveFollow, liveChanged } from "./follow.js";

const meta = (over: Partial<ShowMeta> = {}): ShowMeta => ({
  project: "p",
  figure: 1,
  version: 1,
  spec: {},
  state: "question",
  trail: [],
  added: [],
  display: "inline",
  localization: { locale: "en" },
  rev: 0,
  ...over,
});
const result = (over: Partial<ShowMeta> = {}): FigureStateResult => ({ ...meta(over), title: "F" });
const modelOf = (s: FigureStateResult): FigureModel => reduce(INITIAL, showOf(s));

describe("live follow", () => {
  it("sees a reveal, a new revision, a new version and a newer-version notice", () => {
    const model = modelOf(result());
    expect(liveChanged(model, 0, result())).toBe(false);
    expect(liveChanged(model, 0, result({ state: "exploring" }))).toBe(true);
    expect(liveChanged(model, 0, result({ rev: 1 }))).toBe(true);
    expect(liveChanged(model, undefined, result({ rev: 3 }))).toBe(false);
    expect(liveChanged(model, 0, result({ version: 2 }))).toBe(true);
    expect(liveChanged(model, 0, { ...result(), newerVersion: 2 })).toBe(true);
    expect(liveChanged(INITIAL, 0, result())).toBe(false);
  });

  it("reads the latest version and applies a change once", async () => {
    let model = modelOf(result());
    const reply = { structuredContent: { ...result({ state: "exploring", rev: 1 }) } };
    const callTool = vi.fn(() => Promise.resolve(reply));
    const port = { callTool } as unknown as HostPort;
    const timers = { set: vi.fn(() => 1), clear: vi.fn() };
    const apply = vi.fn((s: FigureStateResult) => {
      model = modelOf(s);
    });
    const follow = new LiveFollow({
      port,
      doc: document,
      timers,
      model: () => model,
      apply,
      superseded: vi.fn(),
    });
    follow.follow(meta(), undefined);
    window.dispatchEvent(new Event("focus"));
    await vi.waitFor(() => {
      expect(apply).toHaveBeenCalledTimes(1);
    });
    expect(callTool).toHaveBeenCalledWith("figure_state", {
      project: "p",
      figure: 1,
      version: 1,
      follow: true,
      known: { rev: 0, state: "question", locale: "en" },
    });
    follow.close();
  });

  it("never follows an older version", () => {
    const timers = { set: vi.fn(() => 1), clear: vi.fn() };
    const follow = new LiveFollow({
      port: {} as HostPort,
      doc: document,
      timers,
      model: () => INITIAL,
      apply: vi.fn(),
      superseded: vi.fn(),
    });
    follow.follow(meta(), 2);
    expect(timers.set).not.toHaveBeenCalled();
    follow.close();
  });
});

it("keeps following after a rejected version without retrying identical failed metadata", async () => {
  const model = modelOf(result()),
    timers = { set: vi.fn(() => 1), clear: vi.fn() };
  let next = result({ version: 2, rev: 1, state: "exploring" });
  const callTool = vi.fn(() => Promise.resolve({ structuredContent: next })),
    apply = vi.fn(() => {
      throw new Error("Rejected view");
    });
  const follow = new LiveFollow({
    port: { callTool } as unknown as HostPort,
    doc: document,
    timers,
    model: () => model,
    apply,
    superseded: vi.fn(),
  });
  follow.follow(meta(), undefined);
  window.dispatchEvent(new Event("focus"));
  await vi.waitFor(() => {
    expect(apply).toHaveBeenCalledTimes(1);
  });
  window.dispatchEvent(new Event("focus"));
  await vi.waitFor(() => {
    expect(callTool).toHaveBeenCalledTimes(2);
  });
  expect(apply).toHaveBeenCalledTimes(1);
  await vi.waitFor(() => {
    expect(timers.set).toHaveBeenCalledTimes(3);
  });
  next = result({ version: 2, rev: 2, state: "exploring" });
  window.dispatchEvent(new Event("focus"));
  await vi.waitFor(() => {
    expect(apply).toHaveBeenCalledTimes(2);
  });
  follow.close();
});

it("drops a pending server response after teardown", async () => {
  let resolve: (reply: unknown) => void = () => {};
  const callTool = vi.fn(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    ),
    apply = vi.fn();
  const follow = new LiveFollow({
    port: { callTool } as unknown as HostPort,
    doc: document,
    timers: { set: () => 1, clear: () => {} },
    model: () => modelOf(result()),
    apply,
    superseded: vi.fn(),
  });
  follow.follow(meta(), undefined);
  window.dispatchEvent(new Event("focus"));
  expect(callTool).toHaveBeenCalledOnce();
  follow.close();
  resolve({ structuredContent: result({ version: 2, rev: 1 }) });
  await Promise.resolve();
  await Promise.resolve();
  expect(apply).not.toHaveBeenCalled();
});
it("drops an old figure's response when another figure owns the view", async () => {
  let resolve: (reply: unknown) => void = () => {},
    model = modelOf(result());
  const callTool = vi.fn(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    ),
    apply = vi.fn();
  const follow = new LiveFollow({
    port: { callTool } as unknown as HostPort,
    doc: document,
    timers: { set: () => 1, clear: () => {} },
    model: () => model,
    apply,
    superseded: vi.fn(),
  });
  follow.follow(meta(), undefined);
  window.dispatchEvent(new Event("focus"));
  model = modelOf(result({ project: "other" }));
  resolve({ structuredContent: result({ version: 2, rev: 1 }) });
  await Promise.resolve();
  await Promise.resolve();
  expect(apply).not.toHaveBeenCalled();
  follow.close();
});
