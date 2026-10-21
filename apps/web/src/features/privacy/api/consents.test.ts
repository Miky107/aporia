import { describe, expect, it } from "vitest";

import { jsonResponse, recordingFetch } from "../../../test/fakes";
import { NOW } from "../../../test/fixtures";
import { listConsents, updateConsent } from "./consents";

const TRACE_CONSENT = {
  purpose: "trace_content",
  granted: false,
  policyVersion: 2,
  recordedAt: NOW,
};

describe("listConsents", () => {
  it("gets every consent purpose in one list with the policy version to send back", async () => {
    const { fetchImpl, calls } = recordingFetch(
      jsonResponse(200, { items: [TRACE_CONSENT], policyVersion: 3 }),
    );
    const consents = await listConsents(fetchImpl);
    expect(consents).toEqual({ items: [TRACE_CONSENT], policyVersion: 3 });
    expect(calls).toEqual([{ url: "/api/v1/me/consents", method: "GET", body: undefined }]);
  });

  it("maps a 401 to a PrivacyApiError with status 401", async () => {
    const { fetchImpl } = recordingFetch(jsonResponse(401, {}));
    await expect(listConsents(fetchImpl)).rejects.toMatchObject({ status: 401 });
  });
});

describe("updateConsent", () => {
  it("puts exactly purpose, granted and policyVersion and returns the new state", async () => {
    const granted = { ...TRACE_CONSENT, granted: true };
    const { fetchImpl, calls } = recordingFetch(jsonResponse(200, granted));
    const state = await updateConsent(
      { purpose: "trace_content", granted: true, policyVersion: 2 },
      fetchImpl,
    );
    expect(state.granted).toBe(true);
    expect(calls).toEqual([
      {
        url: "/api/v1/me/consents",
        method: "PUT",
        body: { purpose: "trace_content", granted: true, policyVersion: 2 },
      },
    ]);
  });

  it("maps a 401 to a PrivacyApiError with status 401", async () => {
    const { fetchImpl } = recordingFetch(jsonResponse(401, {}));
    await expect(
      updateConsent({ purpose: "product_email", granted: false, policyVersion: 1 }, fetchImpl),
    ).rejects.toMatchObject({ status: 401 });
  });
});
