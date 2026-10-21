import { SpanStatusCode, trace } from "@opentelemetry/api";
import { InMemorySpanExporter, SimpleSpanProcessor } from "@opentelemetry/sdk-trace-base";
import { NodeTracerProvider } from "@opentelemetry/sdk-trace-node";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createOtelTracer } from "./tracer.js";
import { anchorIds } from "./trace-anchor.js";

const exporter = new InMemorySpanExporter();
const provider = new NodeTracerProvider({ spanProcessors: [new SimpleSpanProcessor(exporter)] });

beforeAll(() => {
  provider.register();
});

beforeEach(() => {
  exporter.reset();
});

afterAll(async () => {
  await provider.shutdown();
});

const SESSION_KEY = "5f0c2a7e-1b7d-4c1e-9a55-2d9f8e7b6a10:9b1e4d2c-7a3f-4e8b-8c21-0f6a5d4e3b29";

describe("createOtelTracer", () => {
  it("returns the work result", async () => {
    const tracer = createOtelTracer("test");
    await expect(tracer.withSpan("op", { turnId: "t1" }, () => Promise.resolve(7))).resolves.toBe(
      7,
    );
  });

  it("rethrows the failure of the work and marks the span as failed", async () => {
    const tracer = createOtelTracer("test");
    await expect(
      tracer.withSpan("op", {}, () => Promise.reject(new Error("boom"))),
    ).rejects.toThrow("boom");
    const [span] = exporter.getFinishedSpans();
    expect(span?.status.code).toBe(SpanStatusCode.ERROR);
    expect(span?.events.map((event) => event.name)).toContain("exception");
  });

  it("records attributes set on the span handle", async () => {
    const tracer = createOtelTracer("test");
    await tracer.withSpan("op", { "aporia.session_hash": "abc" }, (span) => {
      span.setAttribute("aporia.turn_hash", "def");
      return Promise.resolve();
    });
    expect(exporter.getFinishedSpans()[0]?.attributes).toMatchObject({
      "aporia.session_hash": "abc",
      "aporia.turn_hash": "def",
    });
  });

  it("returns the synchronous result and records failures of withSpanSync", () => {
    const tracer = createOtelTracer("test");
    expect(tracer.withSpanSync("sync", {}, () => 3)).toBe(3);
    expect(() =>
      tracer.withSpanSync("sync", {}, () => {
        throw new Error("sync boom");
      }),
    ).toThrow("sync boom");
    const statuses = exporter.getFinishedSpans().map((span) => span.status.code);
    expect(statuses).toEqual([SpanStatusCode.UNSET, SpanStatusCode.ERROR]);
  });
});

describe("createOtelTracer with a traceKey", () => {
  it("puts spans with a traceKey in the trace derived from that key", async () => {
    const tracer = createOtelTracer("test");
    await tracer.withSpan("turn.submit", {}, () => Promise.resolve(), { traceKey: SESSION_KEY });
    const [span] = exporter.getFinishedSpans();
    expect(span?.spanContext().traceId).toBe(anchorIds(SESSION_KEY).traceId);
    expect(span?.parentSpanContext?.spanId).toBe(anchorIds(SESSION_KEY).spanId);
  });

  it("joins spans sharing a traceKey even when they are started separately", () => {
    const tracer = createOtelTracer("test");
    tracer.withSpanSync("first", {}, () => undefined, { traceKey: SESSION_KEY });
    tracer.withSpanSync("second", {}, () => undefined, { traceKey: SESSION_KEY });
    const traceIds = new Set(exporter.getFinishedSpans().map((span) => span.spanContext().traceId));
    expect([...traceIds]).toEqual([anchorIds(SESSION_KEY).traceId]);
  });

  it("nests spans started inside the work under the span that wraps it", async () => {
    const tracer = createOtelTracer("test");
    await tracer.withSpan("outer", {}, () => Promise.resolve(), { traceKey: SESSION_KEY });
    await tracer.withSpan("parent", {}, () => {
      tracer.withSpanSync("child", {}, () => undefined);
      return Promise.resolve();
    });
    const names = new Map(exporter.getFinishedSpans().map((span) => [span.name, span]));
    expect(names.get("child")?.parentSpanContext?.spanId).toBe(
      names.get("parent")?.spanContext().spanId,
    );
    expect(trace.getActiveSpan()).toBeUndefined();
  });
});
