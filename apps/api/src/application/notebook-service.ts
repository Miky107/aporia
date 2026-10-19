import { projectNotebook, type Notebook } from "../domain/notebook/notebook.js";
import type { Ports } from "../ports/runtime.js";
import type { ThreadService } from "./thread-service.js";

export interface NotebookService {
  forThread(ownerId: string, threadId: string): Promise<Notebook>;
}

export function createNotebookService(deps: { readonly ports: Pick<Ports, "moments">; readonly threads: ThreadService }): NotebookService {
  return {
    forThread: async (ownerId, threadId) => {
      await deps.threads.require(ownerId, threadId);
      return projectNotebook(await deps.ports.moments.listByThread(threadId));
    },
  };
}
