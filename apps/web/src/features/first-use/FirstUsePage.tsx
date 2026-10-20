import type { ReactNode } from "react";

import type { ConversationStatus } from "../session/conversation/conversationStore";
import { Composer } from "../chat/Composer";
import { t } from "../../i18n/t";
import { ExamplePrompts } from "./ExamplePrompts";
import "./first-use.css";

export interface FirstUsePageProps {
  readonly onSubmit: (text: string) => void;
  readonly status: ConversationStatus;
}

/** SPEC-17 step 0: the empty app, one field and three plain examples. */
export function FirstUsePage({ onSubmit, status }: FirstUsePageProps): ReactNode {
  return (
    <main className="first-use">
      <h1 className="first-use__name">{t("app.name")}</h1>
      <div className="first-use__composer">
        <Composer placeholder={t("first.placeholder")} onSubmit={onSubmit} />
      </div>
      {status === "error" ? (
        <p role="alert" className="first-use__error">
          {t("error.submit")}
        </p>
      ) : null}
      <ExamplePrompts />
    </main>
  );
}
