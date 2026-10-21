import type { ReactNode } from "react";

import type { MessageKey } from "../../i18n/en";
import { t } from "../../i18n/t";
import type { TurnNote } from "../thread/threadTypes";

const NOTE_LABEL: Readonly<Record<TurnNote, MessageKey>> = {
  safety: "note.safety",
  reviewed: "note.reviewed",
  fallback: "note.fallback",
};

export interface TurnNotesProps {
  readonly notes: readonly TurnNote[];
  readonly memory: string | null;
}

/** Neutral notices about how the turn was produced, and what was recalled from earlier threads. */
export function TurnNotes({ notes, memory }: TurnNotesProps): ReactNode {
  if (notes.length === 0 && memory === null) {
    return null;
  }
  return (
    <div className="turn-notes">
      {memory !== null ? <p className="memory">{t("memory.label", { text: memory })}</p> : null}
      {notes.length > 0 ? (
        <details className="notes">
          <summary>{t("scene.notes", { n: notes.length })}</summary>
          <ul>
            {notes.map((note) => (
              <li key={note}>{t(NOTE_LABEL[note])}</li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
