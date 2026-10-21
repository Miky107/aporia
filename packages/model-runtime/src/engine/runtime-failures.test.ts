import { describe, expect, it } from "vitest";
import { errorOf, failAttempt, textAttempt, type AttemptScript } from "../testing/index.js";
import { makeEntry } from "../registry/test-fixtures.js";
import { createHarness, ctxOf, expectSingleFinalDone, textTask, typesOf } from "./test-fixtures.js";

const OK = textAttempt(["fine"]);

describe("transport retry — retry budget", () => {
  it("retries once on the same model before any visible event, then succeeds", async () => {
    const h = createHarness({ scripts: { pa: [failAttempt(errorOf("server")), OK] } });
    const events = await h.events(textTask());
    expect(typesOf(events)).toEqual([
      "attempt",
      "usage",
      "retry",
      "attempt",
      "text",
      "usage",
      "done",
    ]);
    const result = expectSingleFinalDone(events);
    expect(result.ok).toBe(true);
    expect(h.providers.pa.calls).toBe(2);
    expect(result.invocation.attempts.map((a) => a.outcome)).toEqual(["server", "ok"]);
    expect(h.clock.now()).toBe(250);
  });

  it("honors retryAfterMs instead of the default backoff", async () => {
    const h = createHarness({
      scripts: { pa: [failAttempt(errorOf("rate_limit", { retryAfterMs: 700 })), OK] },
    });
    const result = await h.run(textTask());
    expect(result.ok).toBe(true);
    expect(h.clock.now()).toBe(700);
  });

  it("retries only once per model, then fails over with a fallback event", async () => {
    const h = createHarness({
      scripts: {
        pa: [failAttempt(errorOf("server")), failAttempt(errorOf("server")), OK],
        pb: [OK],
      },
    });
    const events = await h.events(textTask());
    expect(typesOf(events).filter((t) => t === "retry")).toHaveLength(1);
    expect(events).toContainEqual({ type: "fallback", reason: "server", toModelId: "A2" });
    expect(h.providers.pa.calls).toBe(2);
    expect(h.providers.pb.calls).toBe(1);
  });

  it("does not retry when the deadline leaves no room for a first token", async () => {
    const h = createHarness({ scripts: { pa: [failAttempt(errorOf("server")), OK], pb: [OK] } });
    const events = await h.events(textTask({ timeoutMs: 500 }));
    expect(typesOf(events)).not.toContain("retry");
    expect(h.providers.pa.calls).toBe(1);
    expect(h.providers.pb.calls).toBe(1);
  });
});

describe("transport retry — error classification", () => {
  it("does not retry non-retryable errors (auth) but fails over", async () => {
    const h = createHarness({ scripts: { pa: [failAttempt(errorOf("auth"))], pb: [OK] } });
    const events = await h.events(textTask());
    expect(typesOf(events)).not.toContain("retry");
    expect(events).toContainEqual({ type: "fallback", reason: "auth", toModelId: "A2" });
  });

  it("treats a stream that ends without finish as a retryable network error", async () => {
    const truncated: AttemptScript = [{ type: "start" }];
    const h = createHarness({ scripts: { pa: [truncated, OK] } });
    const result = await h.run(textTask());
    expect(result.ok).toBe(true);
    expect(result.invocation.attempts[0]?.outcome).toBe("network");
  });

  it("maps refusal and content-filter finishes to a non-retryable refusal", async () => {
    const refused: AttemptScript = [{ type: "finish", reason: "refusal" }];
    const filtered: AttemptScript = [{ type: "finish", reason: "content-filter" }];
    const h = createHarness({ scripts: { pa: [refused], pb: [filtered], pc: [OK] } });
    const events = await h.events(textTask());
    const result = expectSingleFinalDone(events);
    expect(result.ok && result.degraded).toBe(true);
    expect(result.invocation.attempts.map((a) => a.outcome)).toEqual(["refusal", "refusal", "ok"]);
  });
});

describe("committed streams", () => {
  const partial: AttemptScript = [
    { type: "text-delta", text: "par" },
    { type: "error", error: errorOf("server") },
  ];

  it("never retries or fails over after a visible event: provider_unavailable, committed", async () => {
    const h = createHarness({ scripts: { pa: [partial, OK], pb: [OK] } });
    const events = await h.events(textTask());
    const result = expectSingleFinalDone(events);
    expect(!result.ok && result.error.kind).toBe("provider_unavailable");
    expect(!result.ok && result.committed).toBe(true);
    expect(typesOf(events)).toEqual(["attempt", "text", "usage", "done"]);
    expect(h.providers.pa.calls).toBe(1);
    expect(h.providers.pb.calls).toBe(0);
  });

  it("does not save failed invocations as reusable", async () => {
    const h = createHarness({ scripts: { pa: [partial] } });
    await h.run(textTask());
    expect(h.invocations.all()).toHaveLength(0);
  });
});

describe("stall failover", () => {
  it("fails over at stallFailoverMs when nothing arrives", async () => {
    const hang: AttemptScript = [{ type: "hang" }];
    const h = createHarness({
      scripts: { pa: [hang], pb: [OK] },
      policy: { stallFailoverMs: 1500 },
    });
    const events = await h.events(textTask());
    expect(events).toContainEqual({ type: "fallback", reason: "stall", toModelId: "A2" });
    expect(expectSingleFinalDone(events).ok).toBe(true);
    expect(h.clock.now()).toBe(1500);
  });

  it("waits a multiple of a slow model's declared first-token latency before calling it a stall", async () => {
    const hang: AttemptScript = [{ type: "hang" }];
    const slow = makeEntry("slow", {}).features;
    const h = createHarness({
      scripts: { pa: [hang], pb: [OK] },
      policy: { stallFailoverMs: 1500 },
      entry: { features: { ...slow, p50FirstTokenMs: 2000 } },
    });
    const events = await h.events(textTask());
    expect(events).toContainEqual({ type: "fallback", reason: "stall", toModelId: "A2" });
    expect(h.clock.now()).toBe(6000);
  });

  it("fails over after a mid-stream stall only when nothing was visible", async () => {
    const slowStart: AttemptScript = [
      { type: "start" },
      { type: "reasoning-delta", chars: 3 },
      { type: "hang" },
    ];
    const h = createHarness({ scripts: { pa: [slowStart], pb: [OK] } });
    const result = await h.run(textTask());
    expect(result.ok).toBe(true);
    expect(h.clock.now()).toBe(1000);
  });

  it("reports provider_unavailable (committed) when it stalls after visible output", async () => {
    const stallAfterText: AttemptScript = [{ type: "text-delta", text: "a" }, { type: "hang" }];
    const h = createHarness({ scripts: { pa: [stallAfterText], pb: [OK] } });
    const result = await h.run(textTask());
    expect(!result.ok && result.error.kind).toBe("provider_unavailable");
    expect(!result.ok && result.committed).toBe(true);
    expect(!result.ok && result.error.causes.map((c) => c.kind)).toEqual(["stall"]);
    expect(h.providers.pb.calls).toBe(0);
  });

  it("resets the stall timer on every event", async () => {
    const slow: AttemptScript = [
      { type: "delay", ms: 800 },
      { type: "text-delta", text: "a" },
      { type: "delay", ms: 800 },
      { type: "text-delta", text: "b" },
      { type: "finish", reason: "stop" },
    ];
    const h = createHarness({ scripts: { pa: [slow] } });
    const result = await h.run(textTask());
    expect(result.ok && result.output).toBe("ab");
    expect(h.clock.now()).toBe(1600);
  });
});

describe("abort and deadline — abort", () => {
  it("aborts through ctx.signal while a provider hangs", async () => {
    const controller = new AbortController();
    const h = createHarness({ scripts: { pa: [[{ type: "hang" }]], pb: [OK] } });
    void h.clock.sleep(100).then(() => {
      controller.abort();
    });
    const events = await h.events(textTask(), ctxOf({ signal: controller.signal }));
    const result = expectSingleFinalDone(events);
    expect(!result.ok && result.error.kind).toBe("aborted");
    expect(h.providers.pb.calls).toBe(0);
    expect(typesOf(events)).not.toContain("fallback");
  });

  it("aborts during retry backoff", async () => {
    const controller = new AbortController();
    const h = createHarness({ scripts: { pa: [failAttempt(errorOf("server")), OK] } });
    void h.clock.sleep(100).then(() => {
      controller.abort();
    });
    const result = await h.run(textTask(), ctxOf({ signal: controller.signal }));
    expect(!result.ok && result.error.kind).toBe("aborted");
    expect(h.providers.pa.calls).toBe(1);
  });

  it("does not call any provider when already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const h = createHarness({ scripts: { pa: [OK] } });
    const result = await h.run(textTask(), ctxOf({ signal: controller.signal }));
    expect(!result.ok && result.error.kind).toBe("aborted");
    expect(h.providers.pa.calls).toBe(0);
  });
});

describe("abort and deadline — deadline", () => {
  it("fails with deadline when the timeout elapses", async () => {
    const h = createHarness({
      scripts: { pa: [[{ type: "hang" }]], pb: [OK] },
      policy: { stallFailoverMs: 8000 },
    });
    const events = await h.events(textTask({ timeoutMs: 500 }));
    const result = expectSingleFinalDone(events);
    expect(!result.ok && result.error.kind).toBe("deadline");
    expect(h.clock.now()).toBe(500);
    expect(h.providers.pb.calls).toBe(0);
  });

  it("stretches the contract deadline by the catalog's profile timeoutScale", async () => {
    const h = createHarness({
      scripts: { pa: [[{ type: "hang" }]], pb: [OK] },
      policy: { stallFailoverMs: 8000 },
      timeoutScale: 3,
    });
    const events = await h.events(textTask({ timeoutMs: 500 }));
    const result = expectSingleFinalDone(events);
    expect(!result.ok && result.error.kind).toBe("deadline");
    expect(h.clock.now()).toBe(1500);
  });

  it("fails with deadline after visible output too", async () => {
    const h = createHarness({
      scripts: { pa: [[{ type: "text-delta", text: "a" }, { type: "hang" }]] },
      policy: { stallFailoverMs: 8000 },
    });
    const result = await h.run(textTask({ timeoutMs: 500 }));
    expect(!result.ok && result.error.kind).toBe("deadline");
    expect(!result.ok && result.committed).toBe(true);
  });
});
