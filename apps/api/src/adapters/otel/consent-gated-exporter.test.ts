import { describe, expect, it } from "vitest";
import {
  BasicTracerProvider,
  InMemorySpanExporter,
  SimpleSpanProcessor,
} from "@opentelemetry/sdk-trace-base";
import { createMemoryConsentPolicy } from "../../infrastructure/memory/consent-policy.js";
import { CURRENT_CONSENT_POLICY_VERSION, type ConsentPolicy } from "../../ports/consent.js";
import { createConsentGatedExporter, OWNER_ATTRIBUTE } from "./consent-gated-exporter.js";

const clock = { now: () => new Date("2026-10-20T00:00:00Z") };
const CONTENT = {
  "gen_ai.prompt": "Explica f(x)",
  "aporia.content": "texto del alumno",
  "output.value": "respuesta",
};
const TIMING = { "aporia.turn_index": 3, "gen_ai.request.model": "model-x" };

/** Lets the gate's asynchronous consent lookup and the export callback run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Ends one span through a gated exporter and returns the attributes the inner exporter received. */
async function exportSpan(consents: ConsentPolicy, attributes: Record<string, string | number>) {
  const inner = new InMemorySpanExporter();
  const provider = new BasicTracerProvider({
    spanProcessors: [new SimpleSpanProcessor(createConsentGatedExporter(inner, consents))],
  });
  provider.getTracer("test").startSpan("turn", { attributes }).end();
  await settle();
  return inner.getFinishedSpans()[0]?.attributes;
}

/** Records the learner's trace_content choice in the given consent policy. */
async function recordTraceContent(consents: ConsentPolicy, granted: boolean): Promise<void> {
  await consents.record("learner-1", {
    purpose: "trace_content",
    granted,
    policyVersion: CURRENT_CONSENT_POLICY_VERSION,
  });
}

/** A consent policy whose reads always fail, to exercise the fail-closed path. */
function brokenConsentPolicy(): ConsentPolicy {
  return {
    latest: () => Promise.reject(new Error("db down")),
    record: () => Promise.reject(new Error("unused")),
  };
}

describe("createConsentGatedExporter", () => {
  it("strips content and the owner for a learner who never granted trace_content", async () => {
    const attributes = await exportSpan(createMemoryConsentPolicy(clock), {
      [OWNER_ATTRIBUTE]: "learner-1",
      ...CONTENT,
      ...TIMING,
    });
    expect(attributes).toEqual(TIMING);
  });

  it("keeps content, without the owner, once the learner grants trace_content", async () => {
    const consents = createMemoryConsentPolicy(clock);
    await recordTraceContent(consents, true);
    const attributes = await exportSpan(consents, {
      [OWNER_ATTRIBUTE]: "learner-1",
      ...CONTENT,
      ...TIMING,
    });
    expect(attributes).toEqual({ ...CONTENT, ...TIMING });
  });

  it("strips content again after the learner revokes", async () => {
    const consents = createMemoryConsentPolicy(clock);
    await recordTraceContent(consents, true);
    await recordTraceContent(consents, false);
    const attributes = await exportSpan(consents, {
      [OWNER_ATTRIBUTE]: "learner-1",
      ...CONTENT,
      ...TIMING,
    });
    expect(attributes).toEqual(TIMING);
  });

  it("exports a span with no owner without its content", async () => {
    const attributes = await exportSpan(createMemoryConsentPolicy(clock), {
      ...CONTENT,
      ...TIMING,
    });
    expect(attributes).toEqual(TIMING);
  });

  it("fails closed when consent cannot be read, and still exports the timing", async () => {
    const attributes = await exportSpan(brokenConsentPolicy(), {
      [OWNER_ATTRIBUTE]: "learner-1",
      ...CONTENT,
      ...TIMING,
    });
    expect(attributes).toEqual(TIMING);
  });
});
