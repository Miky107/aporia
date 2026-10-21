import type { FetchLike } from "../../session/api/http";
import { requestJson } from "./http";
import type { ConsentList, ConsentState, ConsentUpdate } from "./types";

/**
 * GET /me/consents: the recorded state of each consent purpose and the policy version the server asks for now.
 * A change sends that version back on PUT.
 */
export function listConsents(fetchImpl?: FetchLike): Promise<ConsentList> {
  return requestJson<ConsentList>({ method: "GET", path: "/me/consents" }, fetchImpl);
}

/**
 * PUT /me/consents: grants or revokes one purpose. The server appends the change to the history
 * together with the policy version the learner saw.
 */
export function updateConsent(input: ConsentUpdate, fetchImpl?: FetchLike): Promise<ConsentState> {
  return requestJson<ConsentState>(
    {
      method: "PUT",
      path: "/me/consents",
      body: { purpose: input.purpose, granted: input.granted, policyVersion: input.policyVersion },
    },
    fetchImpl,
  );
}
