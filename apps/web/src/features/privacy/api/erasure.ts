import type { FetchLike } from "../../session/api/http";
import { pageQuery, requestJson } from "./http";
import type { KeysetPage } from "./http";
import type { Erasure, ErasureList, ErasureRequest } from "./types";

function erasurePath(erasureId: string): string {
  return `/me/erase/${encodeURIComponent(erasureId)}`;
}

/**
 * POST /me/erase: schedules erasure of the account or one thread (202). Sessions are revoked at once;
 * rows are deleted after the grace period. The body carries only the contract fields.
 */
export function requestErasure(input: ErasureRequest, fetchImpl?: FetchLike): Promise<Erasure> {
  return requestJson<Erasure>(
    { method: "POST", path: "/me/erase", body: { scope: input.scope, threadId: input.threadId } },
    fetchImpl,
  );
}

/** GET /me/erase: one keyset page of past erasures, newest first. A completed erasure is no longer listed. */
export function listErasures(page: KeysetPage = {}, fetchImpl?: FetchLike): Promise<ErasureList> {
  return requestJson<ErasureList>(
    { method: "GET", path: "/me/erase", query: pageQuery(page) },
    fetchImpl,
  );
}

/** GET /me/erase/{erasureId}: erasure status. */
export function getErasure(erasureId: string, fetchImpl?: FetchLike): Promise<Erasure> {
  return requestJson<Erasure>({ method: "GET", path: erasurePath(erasureId) }, fetchImpl);
}

/** POST /me/erase/{erasureId}/cancel: cancels a pending erasure during its grace period. A 409 is a state conflict; read its code. */
export function cancelErasure(erasureId: string, fetchImpl?: FetchLike): Promise<Erasure> {
  return requestJson<Erasure>(
    { method: "POST", path: `${erasurePath(erasureId)}/cancel` },
    fetchImpl,
  );
}
