import { describe, expect, it } from "vitest";

import { t } from "../../i18n/t";
import { ApiError } from "../session/api/http";
import { failureMessage, rejectionMessage } from "./materialMessages";

const rejected = (
  status: number,
  code: string | null,
  retryAfterSeconds: number | null = null,
): ApiError => new ApiError(status, "/materials", { code, retryAfterSeconds });

describe("rejectionMessage", () => {
  it.each([
    ["too-large", 413, "materials.reject.tooLarge"],
    ["unsupported-type", 415, "materials.reject.unsupportedType"],
    ["empty", 422, "materials.reject.empty"],
    ["url-invalid", 422, "materials.reject.urlInvalid"],
    ["url-blocked", 422, "materials.reject.urlBlocked"],
    ["fetch-failed", 502, "materials.reject.fetchFailed"],
    ["git-url-not-allowed", 422, "materials.reject.gitNotAllowed"],
    ["git-failed", 502, "materials.reject.gitFailed"],
  ] as const)("maps %s", (code, status, key) => {
    expect(rejectionMessage(rejected(status, code))).toBe(t(key));
  });

  it("speaks of rate limits with and without a wait, and falls back calmly", () => {
    expect(rejectionMessage(rejected(429, "rate-limited"))).toBe(t("materials.reject.rateLimited"));
    expect(rejectionMessage(rejected(429, null, 9))).toBe(
      t("materials.reject.rateLimitedSeconds", { seconds: 9 }),
    );
    expect(rejectionMessage(rejected(500, "boom"))).toBe(t("materials.reject.generic"));
    expect(rejectionMessage(new Error("offline"))).toBe(t("materials.reject.generic"));
  });
});

describe("failureMessage", () => {
  it("maps known failure codes and never echoes an unknown one", () => {
    expect(failureMessage("too-many-pages")).toBe(t("materials.failure.tooManyPages"));
    expect(failureMessage("embedding-unavailable")).toBe(
      t("materials.failure.embeddingUnavailable"),
    );
    expect(failureMessage("ingest-failed")).toBe(t("materials.failure.generic"));
    expect(failureMessage("something-new")).toBe(t("materials.failure.generic"));
    expect(failureMessage(null)).toBe(t("materials.failure.generic"));
  });
});
