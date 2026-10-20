import { describe, expect, it } from "vitest";
import { makeRequest } from "../adapters/aisdk/test-fixtures.js";
import type { ProviderEvent } from "../domain/events.js";
import {
  createScriptedProvider, errorOf, failAttempt, fragments, jsonAttempt, textAttempt, usage, type ScriptedProvider,
} from "./scripted-provider.js";
import { createVirtualClock, drive } from "./virtual-clock.js";

async function collect(events: AsyncIterable<ProviderEvent>): Promise<ProviderEvent[]> {
  const out: ProviderEvent[] = [];
  for await (const e of events) out.push(e);
  return out;
}

const live = new AbortController().signal;

describe("script builders", () => {
  it("fragments splits by size", () => {
    expect(fragments("abcde", 2)).toEqual(["ab", "cd", "e"]);
    expect(fragments("", 3)).toEqual([]);
    expect(fragments("ab", 1)).toEqual(["a", "b"]);
  });

  it("usage builds a canonical Usage", () => {
    expect(usage(10, 5, 3)).toEqual({ input: { noCache: 10, cacheRead: 3, cacheWrite: 0 }, output: { visible: 5, reasoning: 0 } });
  });

  it("jsonAttempt fragments JSON and ends with usage + finish", () => {
    const steps = jsonAttempt('{"a":1}', 3);
    expect(steps.filter((s) => s.type === "json-delta")).toHaveLength(3);
    expect(steps.at(-1)).toEqual({ type: "finish", reason: "stop" });
  });

  it("failAttempt optionally precedes the error with usage; errorOf builds typed errors", () => {
    expect(failAttempt(errorOf("rate_limit", { retryAfterMs: 5 }))).toEqual([
      { type: "error", error: { kind: "rate_limit", retryable: true, message: "scripted rate_limit", retryAfterMs: 5 } },
    ]);
    expect(failAttempt(errorOf("auth"), usage(1, 0)).map((s) => s.type)).toEqual(["usage", "error"]);
  });
});

describe("scripted provider", () => {
  const clock = createVirtualClock();
  const make = (script: Parameters<typeof createScriptedProvider>[0]["script"]): ScriptedProvider => createScriptedProvider({ clock, script });

  it("replays one script per call and records requests", async () => {
    const p = make([textAttempt(["a", "b"]), textAttempt(["c"])]);
    const r1 = makeRequest();
    const r2 = makeRequest({ seed: 1 });
    expect((await collect(p.stream(r1, live))).filter((e) => e.type === "text-delta")).toHaveLength(2);
    await collect(p.stream(r2, live));
    expect(p.calls).toBe(2);
    expect(p.requests).toEqual([r1, r2]);
    expect(p.id).toBe("scripted");
    expect(p.adapter.kind).toBe("scripted");
  });

  it("past the end of the script it fails with a retryable server error", async () => {
    const p = make([]);
    expect(await collect(p.stream(makeRequest(), live))).toMatchObject([{ type: "error", error: { kind: "server" } }]);
  });

  it("supports a script function of call index and request, and a custom id", async () => {
    const p = createScriptedProvider({ id: "custom", clock, script: (call) => textAttempt([`call${String(call)}`]) });
    const events = await collect(p.stream(makeRequest(), live));
    expect(p.id).toBe("custom");
    expect(events).toContainEqual({ type: "text-delta", text: "call0" });
  });

  it("delay steps sleep on the injected clock", async () => {
    const p = make([[{ type: "delay", ms: 500 }, { type: "text-delta", text: "late" }, { type: "finish", reason: "stop" }]]);
    const start = clock.now();
    const events = await drive(clock, collect(p.stream(makeRequest(), live)));
    expect(events).toHaveLength(2);
    expect(clock.now() - start).toBe(500);
  });

  it("an abort during a delay ends the stream with finish aborted", async () => {
    const p = make([[{ type: "delay", ms: 10_000 }, { type: "text-delta", text: "never" }]]);
    const c = new AbortController();
    const pending = collect(p.stream(makeRequest(), c.signal));
    c.abort();
    expect(await pending).toEqual([{ type: "finish", reason: "aborted" }]);
  });

  it("hang blocks until abort, then finishes aborted", async () => {
    const p = make([[{ type: "text-delta", text: "x" }, { type: "hang" }]]);
    const c = new AbortController();
    const seen: ProviderEvent[] = [];
    const done = (async () => {
      for await (const e of p.stream(makeRequest(), c.signal)) seen.push(e);
    })();
    await new Promise((r) => setImmediate(r));
    expect(seen).toEqual([{ type: "text-delta", text: "x" }]);
    c.abort();
    await done;
    expect(seen.at(-1)).toEqual({ type: "finish", reason: "aborted" });
  });

  it("hang with an already-aborted signal returns immediately", async () => {
    const p = make([[{ type: "hang" }]]);
    const c = new AbortController();
    c.abort();
    expect(await collect(p.stream(makeRequest(), c.signal))).toEqual([{ type: "finish", reason: "aborted" }]);
  });
});
