import type { ReactNode } from "react";

import { useChatStore } from "../features/chat/chatStore";
import { Composer } from "../features/chat/Composer";
import { MessageList } from "../features/chat/MessageList";
import { FirstUsePage } from "../features/first-use/FirstUsePage";
import { useConversation } from "../features/session/useConversation";
import { FocusBar } from "../features/moments/FocusBar";
import { MomentPanel } from "../features/moments/MomentPanel";
import { focusMoment } from "../features/moments/momentActions";
import { useFocusedMoment, useMomentStore } from "../features/moments/momentStore";
import type { PanelMoment } from "../features/moments/momentModel";
import { t } from "../i18n/t";
import { ConnectionStatus } from "./ConnectionStatus";
import "./app.css";

/**
 * The single view of ADR-018: landing while there is no conversation, then the
 * chat column next to the moments panel.
 */
export function AppShell(): ReactNode {
  const items = useChatStore((state) => state.items);
  const { submit, status } = useConversation();
  const focused = useFocusedMoment();
  const returnToPresent = useMomentStore((state) => state.returnToPresent);

  if (items.length === 0) {
    return <FirstUsePage onSubmit={submit} status={status} />;
  }

  return (
    <div className="app-shell">
      <section className="chat-column" aria-label={t("chat.label")}>
        <header className="app-header">
          <span className="app-header__name">{t("app.name")}</span>
          <ConnectionStatus />
        </header>
        <MessageList items={items} onOpenMoment={focusMoment} />
        {focused ? <FocusBar figNumber={focused.figNumber} onReturn={returnToPresent} /> : null}
        <Composer placeholder={composerPlaceholder(focused)} onSubmit={submit} />
        {status === "error" ? (
          <p role="alert" className="app-shell__error">
            {t("error.submit")}
          </p>
        ) : null}
      </section>
      <MomentPanel />
    </div>
  );
}

function composerPlaceholder(focused: PanelMoment | undefined): string {
  return focused
    ? t("composer.followUpPlaceholder", { n: focused.figNumber })
    : t("composer.placeholder");
}
