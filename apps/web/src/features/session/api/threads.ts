import {
  createThreadRequestSchema,
  renameThreadRequestSchema,
  threadListSchema,
  threadSchema,
} from "../contracts";
import type { CreateThreadRequest, Thread } from "../contracts";
import { requestJson } from "./http";
import type { FetchLike } from "./http";

function threadPath(threadId: string): string {
  return `/threads/${encodeURIComponent(threadId)}`;
}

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

/** GET /threads: the learner's threads that are not archived, most recently active first. */
export function listThreads(fetchImpl?: FetchLike): Promise<readonly Thread[]> {
  return requestJson(
    { method: "GET", path: "/threads", okStatuses: [200] },
    threadListSchema,
    fetchImpl,
  );
}

/** GET /threads/{threadId}: one thread, archived or not. */
export function getThread(threadId: string, fetchImpl?: FetchLike): Promise<Thread> {
  return requestJson(
    { method: "GET", path: threadPath(threadId), okStatuses: [200] },
    threadSchema,
    fetchImpl,
  );
}

/** PATCH /threads/{threadId}: renames an open thread. A 409 means the thread is archived. */
export function renameThread(
  threadId: string,
  title: string,
  fetchImpl?: FetchLike,
): Promise<Thread> {
  return requestJson(
    {
      method: "PATCH",
      path: threadPath(threadId),
      body: renameThreadRequestSchema.parse({ title }),
      okStatuses: [200],
    },
    threadSchema,
    fetchImpl,
  );
}

/** POST /threads/{threadId}/archive: takes the thread off the list and keeps its content. Idempotent. */
export function archiveThread(threadId: string, fetchImpl?: FetchLike): Promise<Thread> {
  return requestJson(
    { method: "POST", path: `${threadPath(threadId)}/archive`, okStatuses: [200] },
    threadSchema,
    fetchImpl,
  );
}

/** POST /threads/{threadId}/unarchive: puts an archived thread back on the list. Idempotent. */
export function unarchiveThread(threadId: string, fetchImpl?: FetchLike): Promise<Thread> {
  return requestJson(
    { method: "POST", path: `${threadPath(threadId)}/unarchive`, okStatuses: [200] },
    threadSchema,
    fetchImpl,
  );
}
