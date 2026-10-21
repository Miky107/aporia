import type { ReactNode } from "react";

import { t } from "../../i18n/t";
import type { LearnerItem } from "../thread/threadTypes";

export interface MeBubbleProps {
  readonly text: string;
  readonly role: LearnerItem["role"];
  /** A later turn exists, so the learner's words step back. */
  readonly past: boolean;
}

/** The learner's own words, on the right, so the two voices never blur. */
export function MeBubble({ text, role, past }: MeBubbleProps): ReactNode {
  return (
    <p className={past ? "msg msg--past" : "msg"}>
      <span className="visually-hidden">
        {t(role === "answer" ? "reply.label" : "reply.message")}:{" "}
      </span>
      {text}
    </p>
  );
}
