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
    const follow = new LiveFollow({ port, doc: document, timers, model: () => model, apply });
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
    });
    follow.follow(meta(), 2);
    expect(timers.set).not.toHaveBeenCalled();
    follow.close();
  });
});
