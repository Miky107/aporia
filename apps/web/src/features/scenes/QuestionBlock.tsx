import type { ReactNode } from "react";

import { t } from "../../i18n/t";

export interface QuestionBlockProps {
  readonly text: string;
  /** Waiting for the learner; the composer answers it. Otherwise it reads as asked and settled. */
  readonly open: boolean;
}

/** The one question a turn ends with, set apart from the narration so it is the next thing to think about. */
export function QuestionBlock({ text, open }: QuestionBlockProps): ReactNode {
  return (
    <div className={open ? "question question--open" : "question"}>
      <p className="question__label">{t("scene.question")}</p>
      <p className="question__text">{text}</p>
    </div>
  );
}
