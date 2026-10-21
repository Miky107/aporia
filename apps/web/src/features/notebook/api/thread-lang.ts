import { z } from "zod";

// Generated thread schema, exported by @aporia/core.
import { ThreadSchema } from "@aporia/core/generated";
import type { Thread } from "@aporia/core/generated";
import { requestJson } from "../../session/api/http";
import type { FetchLike } from "../../session/api/http";

/** BCP-47 as the thread schema states it: a primary subtag, then optional subtags. */
const LANG_PATTERN = /^[a-z]{2,3}(-[A-Za-z0-9]{1,8})*$/;

/**
 * PATCH body: a new title, a new thread language, or both. The API refuses unknown keys, so the client does too.
 * The language may change after the first turn (ADR-024).
 */
export const ThreadPatchSchema = z
  .strictObject({
    title: z.string().trim().min(1).max(80).optional(),
    lang: z.string().max(35).regex(LANG_PATTERN).optional(),
  })
  .refine(
    (patch) => patch.title !== undefined || patch.lang !== undefined,
    "a thread patch needs a title or a lang",
  );

export type ThreadPatch = z.input<typeof ThreadPatchSchema>;

/**
 * PATCH /threads/{threadId}: renames the thread and/or sets its language. 404 means no such thread for this learner;
 * 409 means the thread is archived. An empty or malformed patch throws before any request is sent.
 */
export function patchThread(
  threadId: string,
  patch: ThreadPatch,
  fetchImpl?: FetchLike,
): Promise<Thread> {
  return requestJson(
    {
      method: "PATCH",
      path: `/threads/${encodeURIComponent(threadId)}`,
      body: ThreadPatchSchema.parse(patch),
      okStatuses: [200],
    },
    ThreadSchema,
    fetchImpl,
  );
}
