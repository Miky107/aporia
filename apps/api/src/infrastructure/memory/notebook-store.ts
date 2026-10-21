import { EMPTY_PROJECTION } from "../../domain/notebook/entry.js";
import type { NotebookStore } from "../../ports/notebook.js";
import { ownerMap, type MemoryTables } from "./tables.js";

export function createMemoryNotebookStore(tables: MemoryTables): NotebookStore {
  return {
    loadProjection: (ownerId) => Promise.resolve(tables.notebooks.get(ownerId) ?? EMPTY_PROJECTION),
    saveProjection: (ownerId, state) => {
      tables.notebooks.set(ownerId, state);
      return Promise.resolve();
    },
    rememberUtterances: (ownerId, utterances) => {
      const known = ownerMap(tables.utterances, ownerId);
      for (const utterance of utterances) known.set(utterance.id, utterance.text);
      return Promise.resolve();
    },
    utterancesById: (ownerId, ids) => {
      const known = tables.utterances.get(ownerId);
      const found = new Map<string, string>();
      for (const id of ids) {
        const text = known?.get(id);
        if (text !== undefined) found.set(id, text);
      }
      return Promise.resolve(found);
    },
    loadSummary: (ownerId, threadId) =>
      Promise.resolve(tables.summaries.get(ownerId)?.get(threadId) ?? null),
    saveSummary: (ownerId, threadId, summary) => {
      ownerMap(tables.summaries, ownerId).set(threadId, summary);
      return Promise.resolve();
    },
  };
}
