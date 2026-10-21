import { describe, expect, it } from "vitest";
import type { TraceExportConfig } from "../../ports/trace-export.js";
import { selectSpanExportTargets } from "./export-selection.js";

const ENABLED: TraceExportConfig = { OTEL_ENABLED: true };
const LANGFUSE = {
  LANGFUSE_BASE_URL: "https://cloud.langfuse.com",
  LANGFUSE_PUBLIC_KEY: "pk",
  LANGFUSE_SECRET_KEY: "sk",
};

describe("selectSpanExportTargets", () => {
  it("selects nothing when tracing is disabled, even with backends configured", () => {
    expect(
      selectSpanExportTargets({
        OTEL_ENABLED: false,
        OTEL_EXPORTER_OTLP_ENDPOINT: "http://localhost:4318",
        ...LANGFUSE,
      }),
    ).toEqual([]);
  });

  it("falls back to the console when enabled without a backend", () => {
    expect(selectSpanExportTargets(ENABLED)).toEqual(["console"]);
  });

  it("selects the OTLP endpoint when one is configured", () => {
    expect(
      selectSpanExportTargets({ ...ENABLED, OTEL_EXPORTER_OTLP_ENDPOINT: "http://localhost:4318" }),
    ).toEqual(["otlp"]);
  });

  it("selects Langfuse only when its base URL and both keys are present", () => {
    expect(selectSpanExportTargets({ ...ENABLED, ...LANGFUSE })).toEqual(["langfuse"]);
    expect(
      selectSpanExportTargets({
        ...ENABLED,
        LANGFUSE_BASE_URL: LANGFUSE.LANGFUSE_BASE_URL,
        LANGFUSE_PUBLIC_KEY: "pk",
      }),
    ).toEqual(["console"]);
  });

  it("runs every configured remote backend in a fixed order", () => {
    expect(
      selectSpanExportTargets({
        ...ENABLED,
        ...LANGFUSE,
        OTEL_EXPORTER_OTLP_ENDPOINT: "http://collector:4318",
      }),
    ).toEqual(["otlp", "langfuse"]);
  });
});
