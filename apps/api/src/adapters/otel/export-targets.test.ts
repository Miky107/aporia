import { describe, expect, it } from "vitest";
import { BatchSpanProcessor, SimpleSpanProcessor } from "@opentelemetry/sdk-trace-base";
import { createMemoryConsentPolicy } from "../../infrastructure/memory/consent-policy.js";
import { createSpanProcessor } from "./export-targets.js";

const CONFIG = {
  OTEL_ENABLED: true,
  OTEL_EXPORTER_OTLP_ENDPOINT: "http://localhost:4318/",
  LANGFUSE_BASE_URL: "https://cloud.langfuse.com",
  LANGFUSE_PUBLIC_KEY: "pk-lf",
  LANGFUSE_SECRET_KEY: "sk-lf",
};

const CONSENTS = createMemoryConsentPolicy({ now: () => new Date("2026-10-20T00:00:00Z") });

describe("createSpanProcessor", () => {
  it("prints console spans as they end", () => {
    expect(createSpanProcessor("console", CONFIG, CONSENTS)).toBeInstanceOf(SimpleSpanProcessor);
  });

  it("batches remote backends", () => {
    expect(createSpanProcessor("otlp", CONFIG, CONSENTS)).toBeInstanceOf(BatchSpanProcessor);
    expect(createSpanProcessor("langfuse", CONFIG, CONSENTS)).toBeInstanceOf(BatchSpanProcessor);
  });
});
