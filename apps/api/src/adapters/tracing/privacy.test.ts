import type { Utterance } from "@aporia/core/generated";
import type { TurnInput, Tutor } from "@aporia/tutor";
import { InMemorySpanExporter, SimpleSpanProcessor } from "@opentelemetry/sdk-trace-base";
import { NodeTracerProvider } from "@opentelemetry/sdk-trace-node";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTurnService } from "../../application/turn-service.js";
import type { Tracer } from "../../ports/observability.js";
import type { ConsentPolicy } from "../../ports/consent.js";
import { createConsentGatedExporter } from "../otel/consent-gated-exporter.js";
import { createOtelRuntimeTracer } from "../otel/runtime-tracer.js";
import { createOtelTracer } from "../otel/tracer.js";
import { sessionHash, turnHash } from "../system/telemetry-keys.js";
import { withTurnSpan } from "./tutor-spans.js";

const OWNER_ID = "7c1f0e9a-2d4b-4f6a-8e3c-5b9d1a0f2e7c";
const SESSION_ID = "5f0c2a7e-1b7d-4c1e-9a55-2d9f8e7b6a10";
const THREAD_ID = "e2b7c4d1-8f3a-4c9e-b6d2-1a5f7e3c9b08";
const TURN_ID = "9b1e4d2c-7a3f-4e8b-8c21-0f6a5d4e3b29";
const LEARNER_TEXT = "my grandmother owes the tax office";

// Production wiring: the sink sits behind the consent gate, which is what strips content and the raw owner id.
const sink = new InMemorySpanExporter();
let contentGranted = false;
const consents: ConsentPolicy = {
  latest: () =>
    Promise.resolve(
      contentGranted
        ? [{ purpose: "trace_content", granted: true, policyVersion: 99, recordedAt: new Date() }]
        : [],
    ),
  record: () => Promise.reject(new Error("not used")),
};
const provider = new NodeTracerProvider({
  spanProcessors: [new SimpleSpanProcessor(createConsentGatedExporter(sink, consents))],
});

/** The gate exports after an asynchronous consent lookup, so let it settle before reading the sink. */
async function exportedSpans(): Promise<ReturnType<InMemorySpanExporter["getFinishedSpans"]>> {
  await new Promise((resolve) => setTimeout(resolve, 10));
  return sink.getFinishedSpans();
}

beforeAll(() => {
  provider.register();
});

beforeEach(() => {
  sink.reset();
  contentGranted = false;
});

afterAll(async () => {
  await provider.shutdown();
});

const utterance: Utterance = { clientSeq: 1, modality: "text", lang: "en", text: LEARNER_TEXT };

/** The real submit path with stubbed storage: records `turn.submit`. */
async function submitTurn(tracer: Tracer): Promise<void> {
  const service = createTurnService({
    turns: {
      findByClientSeq: () => Promise.resolve(undefined),
      insertIfAbsent: () => Promise.resolve(true),
    },
    events: { record: () => Promise.resolve() },
    turnIds: { next: () => TURN_ID },
    clock: { now: () => new Date("2026-10-20T00:00:00Z") },
    sessions: {
      requireOwned: () => Promise.resolve({ id: SESSION_ID, threadId: THREAD_ID, endedAt: null }),
    },
    runner: { start: () => undefined },
    threads: { adoptLang: () => Promise.resolve() },
    tracer,
  } as never);
  await service.submit(OWNER_ID, SESSION_ID, utterance);
}

/** The tutor decorator around a stub turn: records `turn.run`. */
async function runTurn(tracer: Tracer): Promise<void> {
  const tutor: Tutor = { runTurn: () => Promise.resolve({ status: "completed" } as never) };
  const input = {
    sessionId: SESSION_ID,
    threadId: THREAD_ID,
    turnId: TURN_ID,
    utterance,
  } as unknown as TurnInput;
  await withTurnSpan(tutor, tracer).runTurn(input, {} as never, new AbortController().signal);
}

describe("span privacy", () => {
  it("exports hashed identifiers only, never raw ids or learner text", async () => {
    const tracer = createOtelTracer("privacy-test");
    await submitTurn(tracer);
    await runTurn(tracer);
    createOtelRuntimeTracer("privacy-test")
      .startSpan("ai.task.plan.turn", { "aporia.prompt_version": "v4" })
      .end("ok");

    const spans = await exportedSpans();
    expect(spans.map((span) => span.name)).toEqual([
      "turn.submit",
      "turn.run",
      "ai.task.plan.turn",
    ]);
    const exported = JSON.stringify(
      spans.map((span) => ({ name: span.name, attributes: span.attributes })),
    );
    for (const raw of [OWNER_ID, SESSION_ID, THREAD_ID, TURN_ID, LEARNER_TEXT])
      expect(exported).not.toContain(raw);
    expect(spans[0]?.attributes).toMatchObject({
      "aporia.session_hash": sessionHash(SESSION_ID),
      "aporia.turn_hash": turnHash(TURN_ID),
    });
  });

  it("keeps turn.submit and turn.run in one trace", async () => {
    const tracer = createOtelTracer("privacy-test");
    await submitTurn(tracer);
    await runTurn(tracer);
    const [submit, run] = await exportedSpans();
    expect(submit?.spanContext().traceId).toBe(run?.spanContext().traceId);
  });

  const emitContentSpan = (): void => {
    createOtelTracer("privacy-test").withSpanSync(
      "ai.content.probe",
      { "aporia.owner_id": OWNER_ID, "aporia.content": LEARNER_TEXT },
      () => undefined,
    );
  };

  it("strips content and the owner id when the owner has not granted trace_content", async () => {
    emitContentSpan();
    const [span] = await exportedSpans();
    expect(span?.attributes).toEqual({});
    expect(JSON.stringify(span?.attributes)).not.toContain(OWNER_ID);
  });

  it("keeps content, but still never the owner id, when the owner granted trace_content", async () => {
    contentGranted = true;
    emitContentSpan();
    const [span] = await exportedSpans();
    expect(span?.attributes).toEqual({ "aporia.content": LEARNER_TEXT });
  });
});
