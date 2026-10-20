import type { ReactNode } from "react";

import { t } from "../../i18n/t";

export interface UserMessageProps {
  readonly text: string;
}

export function UserMessage({ text }: UserMessageProps): ReactNode {
  return (
    <li className="message message--user">
      <span className="message__speaker">{t("chat.speaker.you")}</span>
      <p className="message__text">{text}</p>
    </li>
  );
}
