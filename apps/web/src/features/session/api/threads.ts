import { createThreadRequestSchema, threadSchema } from "../contracts";
import type { CreateThreadRequest, Thread } from "../contracts";
import { requestJson } from "./http";
import type { FetchLike } from "./http";

/** POST /threads: a goal becomes a thread; the session starts lazily on the first turn. */
export function createThread(input: CreateThreadRequest, fetchImpl?: FetchLike): Promise<Thread> {
  return requestJson(
    {
      method: "POST",
      path: "/threads",
      body: createThreadRequestSchema.parse(input),
      okStatuses: [201],
    },
    threadSchema,
    fetchImpl,
  );
}
