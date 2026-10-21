import { CoverageRowSchema } from "@aporia/core/generated";
import { z } from "zod";

import type { FetchLike } from "../../session/api/http";
import { requestJson } from "./http";
import type { CoverageRow } from "./types";

const CoverageListSchema = z.array(CoverageRowSchema);

/** GET /threads/{threadId}/coverage: one row per concept the thread touched, reduced from the coverage ledger. */
export function getCoverage(threadId: string, fetchImpl?: FetchLike): Promise<CoverageRow[]> {
  return requestJson(
    { method: "GET", path: `/threads/${encodeURIComponent(threadId)}/coverage` },
    CoverageListSchema,
    fetchImpl,
  );
}
