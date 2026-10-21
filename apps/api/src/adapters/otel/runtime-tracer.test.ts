import { SpanStatusCode, TraceFlags } from "@opentelemetry/api";
import { InMemorySpanExporter, SimpleSpanProcessor } from "@opentelemetry/sdk-trace-base";
import { NodeTracerProvider } from "@opentelemetry/sdk-trace-node";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createOtelRuntimeTracer, parseTraceparent } from "./runtime-tracer.js";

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

const TRACE_ID = "4bf92f3577b34da6a3ce929d0e0e4736";
const PARENT_ID = "00f067aa0ba902b7";

describe("parseTraceparent", () => {
  it("reads a sampled W3C traceparent as a remote span context", () => {
    expect(parseTraceparent(`00-${TRACE_ID}-${PARENT_ID}-01`)).toEqual({
      traceId: TRACE_ID,
      spanId: PARENT_ID,
      traceFlags: TraceFlags.SAMPLED,
      isRemote: true,
    });
  });

  it("clears the sampled flag when the header says not sampled", () => {
    expect(parseTraceparent(`00-${TRACE_ID}-${PARENT_ID}-00`)?.traceFlags).toBe(TraceFlags.NONE);
  });

  it.each([
    ["an unknown version", `01-${TRACE_ID}-${PARENT_ID}-01`],
    ["a short trace id", `00-4bf92f-${PARENT_ID}-01`],
    ["an all-zero trace id", `00-${"0".repeat(32)}-${PARENT_ID}-01`],
    ["free text", "not a traceparent"],
  ])("rejects %s", (_label, value) => {
    expect(parseTraceparent(value)).toBeUndefined();
  });
});

describe("createOtelRuntimeTracer", () => {
  it("records the attributes given at start and later", () => {
    const span = createOtelRuntimeTracer("test").startSpan("ai.task.plan_turn", {
      "aporia.prompt_version": "v4",
    });
    span.setAttributes({ "aporia.cost_micro_usd": 12 });
    span.end("ok");
    expect(exporter.getFinishedSpans()[0]).toMatchObject({
      name: "ai.task.plan_turn",
      attributes: { "aporia.prompt_version": "v4", "aporia.cost_micro_usd": 12 },
    });
  });

  it("marks the span as failed when it ends with error", () => {
    createOtelRuntimeTracer("test").startSpan("ai.task.plan_turn").end("error");
    expect(exporter.getFinishedSpans()[0]?.status.code).toBe(SpanStatusCode.ERROR);
  });

  it("parents the span on the traceparent it is given", () => {
    createOtelRuntimeTracer("test")
      .startSpan("ai.task.plan_turn", {}, `00-${TRACE_ID}-${PARENT_ID}-01`)
      .end("ok");
    const [span] = exporter.getFinishedSpans();
    expect(span?.spanContext().traceId).toBe(TRACE_ID);
    expect(span?.parentSpanContext?.spanId).toBe(PARENT_ID);
  });

  it("nests child spans under their parent", () => {
    const parent = createOtelRuntimeTracer("test").startSpan("ai.task.plan_turn");
    parent.startChild("ai.attempt", { "gen_ai.response.model": "m" }).end("ok");
    parent.end("ok");
    const names = new Map(exporter.getFinishedSpans().map((span) => [span.name, span]));
    expect(names.get("ai.attempt")?.parentSpanContext?.spanId).toBe(
      names.get("ai.task.plan_turn")?.spanContext().spanId,
    );
    expect(names.get("ai.attempt")?.spanContext().traceId).toBe(
      names.get("ai.task.plan_turn")?.spanContext().traceId,
    );
  });
});
