import type { MomentList, Notebook, Thread } from "@aporia/core/generated";

import { getThread, unarchiveThread } from "../session/api/threads";
import { listThreadMoments, searchThreads } from "./api/moments";
import { getNotebook } from "./api/notebook";
import { patchThread } from "./api/thread-lang";

/** The reads and writes the notebook page needs; tests pass fakes, the app passes the HTTP clients. */
export interface NotebookApi {
  readonly getThread: (threadId: string) => Promise<Thread>;
  readonly getNotebook: (threadId: string, cursor?: string) => Promise<Notebook>;
  readonly listMoments: (threadId: string, cursor?: string) => Promise<MomentList>;
  readonly setLang: (threadId: string, lang: string) => Promise<Thread>;
  readonly searchThreads: (query: string) => Promise<Thread[]>;
  /** Puts an archived thread back on the list. */
  readonly unarchive: (threadId: string) => Promise<Thread>;
}

const EXPLANATIONS_PAGE = 20;
const MOMENTS_PAGE = 20;

export const httpNotebookApi: NotebookApi = {
  getThread: (threadId) => getThread(threadId),
  getNotebook: (threadId, cursor) =>
    getNotebook(
      threadId,
      cursor === undefined ? { limit: EXPLANATIONS_PAGE } : { limit: EXPLANATIONS_PAGE, cursor },
    ),
  listMoments: (threadId, cursor) =>
    listThreadMoments(
      threadId,
      cursor === undefined ? { limit: MOMENTS_PAGE } : { limit: MOMENTS_PAGE, cursor },
    ),
  setLang: (threadId, lang) => patchThread(threadId, { lang }),
  searchThreads: (query) => searchThreads(query),
  unarchive: (threadId) => unarchiveThread(threadId),
};
