import type { Repositories } from "@aporia/db";
import type { EngineStore } from "../shared/engine-store.js";
import { parseEngine } from "../shared/engine-store.js";
import type { Directory } from "./directory.js";

/**
 * The engine position lives in `interaction.threads.engine`, read and written under the owner's RLS scope. The stance it
 * carries also sets `threads.mode`, so the column always shows the stance the tutor works in.
 */
export function createDbEngineStore(repos: Repositories, directory: Directory): EngineStore {
  return {
    load: async (threadId) =>
      parseEngine(await repos.threads.readEngine(directory.thread(threadId).ownerId, threadId)),
    save: (threadId, snapshot) =>
      repos.threads.saveEngine(
        directory.thread(threadId).ownerId,
        threadId,
        { ...snapshot },
        snapshot.stance?.mode,
      ),
  };
}
