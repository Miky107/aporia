import { describe, expect, it } from "vitest";
import { createMemoryConsentPolicy } from "../../infrastructure/memory/consent-policy.js";
import { startOtel } from "./sdk.js";

const CONSENTS = createMemoryConsentPolicy({ now: () => new Date("2026-10-20T00:00:00Z") });

describe("startOtel", () => {
  it("does nothing when tracing is disabled", async () => {
    await expect(startOtel({ OTEL_ENABLED: false }, CONSENTS).shutdown()).resolves.toBeUndefined();
  });

  it("flushes and releases an enabled console exporter on shutdown", async () => {
    await expect(startOtel({ OTEL_ENABLED: true }, CONSENTS).shutdown()).resolves.toBeUndefined();
  });

  it("shuts down an OTLP exporter with no buffered spans without waiting on the network", async () => {
    const handle = startOtel(
      { OTEL_ENABLED: true, OTEL_EXPORTER_OTLP_ENDPOINT: "http://127.0.0.1:9" },
      CONSENTS,
    );
    await expect(handle.shutdown()).resolves.toBeUndefined();
  });
});
