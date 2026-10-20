import type { ReactNode } from "react";

import { t } from "../../i18n/t";

export interface TutorMessageProps {
  readonly text: string;
}

export function TutorMessage({ text }: TutorMessageProps): ReactNode {
  return (
    <li className="message message--tutor">
      <span className="message__speaker">{t("chat.speaker.tutor")}</span>
      <p className="message__text">{text}</p>
    </li>
  );
}
