import type { MomentRef } from "../moment/moment.js";

export interface NotebookLine {
  readonly text: string;
  readonly momentId: string | null;
  readonly figNumber: number | null;
  readonly nodeId: string;
}

export interface Notebook {
  readonly discovered: readonly NotebookLine[];
  readonly toReview: readonly NotebookLine[];
  readonly pending: readonly NotebookLine[];
}

export function nodeIdForMoment(momentId: string): string {
  return `m_${momentId}`;
}

function pinnedLine(moment: MomentRef, text: string): NotebookLine {
  return { text, momentId: moment.id, figNumber: moment.figNumber, nodeId: nodeIdForMoment(moment.id) };
}

/**
 * Phase 0 projection: pinned moments form "discovered". The other two readings
 * depend on hypotheses and reviews that do not exist yet, so they stay empty.
 */
export function projectNotebook(moments: readonly MomentRef[]): Notebook {
  const discovered = moments.flatMap((moment) =>
    moment.pinnedName === null ? [] : [pinnedLine(moment, moment.pinnedName)],
  );
  return { discovered, toReview: [], pending: [] };
}
