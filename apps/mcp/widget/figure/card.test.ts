// @vitest-environment jsdom
// Decision 004: the newest card of a figure is live and earlier cards are history. A card polls only while it is the live
// one; once a newer card shows, it stays at the last state it showed, read-only, with a notice.
import { describe, expect, it, vi } from "vitest";
import type { FigureStateResult, ShowMeta } from "../../src/shared/types.js";
import type { HostPort } from "../shared/host.js";
import { textFor } from "../shared/i18n.js";
import { LiveFollow } from "./live/follow.js";
import { hintOfInput, readArgs, readBack } from "./live/recover.js";
import { INITIAL, isReadOnly, reduce, showOf, type FigureModel } from "./state/machine.js";
import { persistInput } from "./sync.js";
import { noticeLines } from "./view/notices.js";

const meta = (over: Partial<ShowMeta> = {}): ShowMeta => ({
  project: "p",
  figure: 1,
  version: 1,
  card: "a",
  spec: {},
  state: "exploring",
  trail: [],
  added: [],
  display: "inline",
  localization: { locale: "en" },
  rev: 1,
  ...over,
});
const result = (over: Partial<ShowMeta> = {}): FigureStateResult => ({ ...meta(over), title: "F" });
const modelOf = (s: FigureStateResult): FigureModel => reduce(INITIAL, showOf(s));

function followed(reply: () => FigureStateResult, own: ShowMeta = meta()) {
  const model = modelOf({ ...own, title: "F" });
  const callTool = vi.fn(() => Promise.resolve({ structuredContent: reply() }));
  const timers = { set: vi.fn(() => 1), clear: vi.fn() };
  const apply = vi.fn();
  const superseded = vi.fn();
  const follow = new LiveFollow({
    port: { callTool } as unknown as HostPort,
    doc: document,
    timers,
    model: () => model,
    apply,
    superseded,
  });
  follow.follow(own, undefined);
  return { follow, callTool, timers, apply, superseded };
}

describe("a card follows only while it is the live card", () => {
  it("asks figure_state with its own card id and applies a change of the live card", async () => {
    const run = followed(() => result({ rev: 2 }));
    window.dispatchEvent(new Event("focus"));
    await vi.waitFor(() => {
      expect(run.apply).toHaveBeenCalledTimes(1);
    });
    expect(run.callTool).toHaveBeenCalledWith(
      "figure_state",
      expect.objectContaining({ card: "a", follow: true }),
    );
    expect(run.superseded).not.toHaveBeenCalled();
    run.follow.close();
  });

  it("freezes without applying when another card is live, and stops polling", async () => {
    const run = followed(() => result({ card: "b", version: 2, rev: 5 }));
    window.dispatchEvent(new Event("focus"));
    await vi.waitFor(() => {
      expect(run.superseded).toHaveBeenCalledTimes(1);
    });
    expect(run.apply).not.toHaveBeenCalled();
    window.dispatchEvent(new Event("focus"));
    await Promise.resolve();
    expect(run.callTool).toHaveBeenCalledTimes(1);
    run.follow.close();
  });

  it("treats a card without an id as history once the figure has a live card", async () => {
    const legacy = meta();
    delete legacy.card;
    const run = followed(() => result({ card: "b", rev: 2 }), legacy);
    window.dispatchEvent(new Event("focus"));
    await vi.waitFor(() => {
      expect(run.superseded).toHaveBeenCalledTimes(1);
    });
    expect(run.apply).not.toHaveBeenCalled();
    run.follow.close();
  });
});

describe("a superseded card", () => {
  const frozen = reduce(modelOf(result()), { type: "superseded" });

  it("is read-only, says the figure continues below, and records nothing", () => {
    expect(isReadOnly(frozen)).toBe(true);
    expect(noticeLines(frozen, textFor({ locale: "en" }))).toEqual([
      "This figure continues below.",
    ]);
    const spanish = textFor({
      locale: "es",
      messages: { "widget.continues": "Esta figura sigue más abajo" },
    });
    expect(noticeLines(frozen, spanish)).toEqual(["Esta figura sigue más abajo"]);
    expect(persistInput(frozen, [])).toBeUndefined();
  });

  it("sends its card id with what the person did while it is live", () => {
    expect(persistInput(modelOf(result()), [])).toMatchObject({ card: "a", version: 1 });
  });
});

describe("recovery stays in the card's own figure", () => {
  it("never asks for the last figure shown", async () => {
    expect(readArgs({ project: "p", figure: 2, card: "x" })).toEqual({
      project: "p",
      figure: 2,
      version: 1,
      follow: true,
    });
    expect(readArgs({ project: "p", figure: 2, version: 3, card: "x" })).toEqual({
      project: "p",
      figure: 2,
      version: 3,
      card: "x",
    });
    expect(readArgs({ project: "p" })).toBeUndefined();
    expect(readArgs({})).toBeUndefined();
    const port = { callTool: vi.fn() };
    expect(await readBack(port, { project: "p" })).toBeUndefined();
    expect(port.callTool).not.toHaveBeenCalled();
    expect(hintOfInput({ project: "p", scene: "x" })).toEqual({ project: "p" });
  });
});
