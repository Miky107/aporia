import { describe, expect, it } from "vitest";
import { errorOf, usage } from "../testing/index.js";
import type { ProviderEvent } from "../domain/events.js";
import { ZERO_USAGE } from "../domain/usage.js";
import { applyEvent, newAttemptState, type EventConfig } from "./attempt-state.js";

const cfg = (over: Partial<EventConfig> = {}): EventConfig => ({ now: () => 130, startedAt: 100, validatePartial: () => true, ...over });
const apply = (s: ReturnType<typeof newAttemptState>, ev: ProviderEvent, c = cfg()): ReturnType<typeof applyEvent> => applyEvent(s, ev, c);

describe("newAttemptState", () => {
  it("starts empty, without a parser for text", () => {
    const s = newAttemptState(undefined);
    expect(s).toMatchObject({ chunks: [], replay: [], parser: undefined, usage: ZERO_USAGE, committed: false, finish: undefined, error: undefined });
  });

  it("creates a parser for structured output", () => {
    expect(newAttemptState(["/a"]).parser).toBeDefined();
  });
});

describe("applyEvent: text mode", () => {
  it("emits text, commits, and records the first-token time and replay", () => {
    const s = newAttemptState(undefined);
    expect(apply(s, { type: "text-delta", text: "hi" })).toEqual([{ type: "text", text: "hi" }]);
    expect(s.committed).toBe(true);
    expect(s.firstTokenMs).toBe(30);
    expect(s.replay).toEqual([{ type: "text", text: "hi" }]);
    apply(s, { type: "text-delta", text: "!" }, cfg({ now: () => 999 }));
    expect(s.firstTokenMs).toBe(30);
    expect(s.chunks).toEqual(["hi", "!"]);
  });

  it("does not commit on empty deltas", () => {
    const s = newAttemptState(undefined);
    expect(apply(s, { type: "text-delta", text: "" })).toEqual([]);
    expect(s.committed).toBe(false);
    expect(s.firstTokenMs).toBeUndefined();
  });

  it("ignores json-delta in text mode", () => {
    const s = newAttemptState(undefined);
    expect(apply(s, { type: "json-delta", text: "{}" })).toEqual([]);
    expect(s.chunks).toEqual([]);
  });

  it("never emits or commits for reasoning deltas", () => {
    const s = newAttemptState(undefined);
    expect(apply(s, { type: "reasoning-delta", chars: 100 })).toEqual([]);
    expect(s.committed).toBe(false);
  });
});

describe("applyEvent: structured mode", () => {
  it("emits partials for closed subtrees only, from json and text deltas", () => {
    const s = newAttemptState(["/a"]);
    expect(apply(s, { type: "json-delta", text: '{"a":"x' })).toEqual([]);
    expect(s.committed).toBe(false);
    expect(apply(s, { type: "text-delta", text: 'y"}' })).toEqual([{ type: "partial", pointer: "/a", value: "xy" }]);
    expect(s.committed).toBe(true);
    expect(s.replay).toHaveLength(1);
    expect(s.chunks.join("")).toBe('{"a":"xy"}');
  });

  it("withholds partials rejected by validatePartial", () => {
    const s = newAttemptState(["/a"]);
    expect(apply(s, { type: "json-delta", text: '{"a":1}' }, cfg({ validatePartial: () => false }))).toEqual([]);
    expect(s.committed).toBe(false);
  });
});

describe("applyEvent: bookkeeping", () => {
  it("captures model version, usage with reported cost, finish and error", () => {
    const s = newAttemptState(undefined);
    apply(s, { type: "start", modelVersion: "v9" });
    apply(s, { type: "usage", usage: usage(3, 4), reportedCostMicroUsd: 7 });
    apply(s, { type: "finish", reason: "length" });
    apply(s, { type: "error", error: errorOf("server") });
    expect(s).toMatchObject({ modelVersion: "v9", reportedCostMicroUsd: 7, finish: "length", usage: usage(3, 4) });
    expect(s.error?.kind).toBe("server");
  });

  it("keeps the model version undefined when start carries none", () => {
    const s = newAttemptState(undefined);
    apply(s, { type: "start" });
    expect(s.modelVersion).toBeUndefined();
  });
});
