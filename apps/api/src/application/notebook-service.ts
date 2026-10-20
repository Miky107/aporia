import { withPinnedNames } from "../domain/moment/pin.js";
import { projectNotebook, type Notebook } from "../domain/notebook/notebook.js";
import type { MomentPinReader, MomentReader } from "../ports/repositories.js";
import type { ThreadService } from "./thread-service.js";

export interface NotebookService {
  forThread(ownerId: string, threadId: string): Promise<Notebook>;
}

export function createNotebookService(moments: MomentReader, pins: MomentPinReader, threads: ThreadService): NotebookService {
  return {
    forThread: async (ownerId, threadId) => {
      await threads.require(ownerId, threadId);
      const [all, pinned] = await Promise.all([moments.listByThread(ownerId, threadId), pins.listByThread(ownerId, threadId)]);
      return projectNotebook(withPinnedNames(all, pinned));
    },
  };
}
