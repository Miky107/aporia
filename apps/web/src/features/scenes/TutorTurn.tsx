import type { ReactNode } from "react";

import { t } from "../../i18n/t";
import type { SayEntry } from "../thread/threadScenes";
import { Narration } from "./Narration";
import { QuestionBlock } from "./QuestionBlock";
import { TurnNotes } from "./TurnNotes";

export interface TutorTurnProps {
  readonly entry: SayEntry;
}

/**
 * One tutor turn inside a card: narration, then its question. A turn that ended with no tutor text shows a system notice
 * in place of a line, so nothing reads as the tutor speaking.
 */
export function TutorTurn({ entry }: TutorTurnProps): ReactNode {
  const unanswered =
    entry.text === "" && entry.question === null && entry.notes.includes("fallback");
  const notes = unanswered ? entry.notes.filter((note) => note !== "fallback") : entry.notes;
  return (
    <div className={entry.past ? "say say--past" : "say"}>
      {unanswered ? (
        <p role="status" className="system-notice">
          {t("notice.unanswered")}
        </p>
      ) : (
        <Narration text={entry.text} streaming={entry.streaming} />
      )}
      {entry.question !== null ? <QuestionBlock text={entry.question} open={entry.open} /> : null}
      <TurnNotes notes={notes} memory={entry.memory} />
    </div>
  );
}
