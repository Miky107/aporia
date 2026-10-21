import { lazy, Suspense, useMemo } from "react";
import type { ReactNode } from "react";
import { useStore } from "zustand";

import { useVoiceTurns } from "../features/voice/useVoiceTurns";
import { focusComposer } from "../features/composer/composerFocus";
import type { VoiceTurnInfo } from "../features/session/submitLearnerTurn";
import { useConversation } from "../features/session/useConversation";
import { useMapPath } from "../features/curriculum/useMapPath";
import { conversationStore } from "../features/session/conversation/conversationStore";
import { mapNodes } from "../features/thread/threadMap";
import { openQuestion, threadColumn } from "../features/thread/threadScenes";
import { threadStore, useThreadStore } from "../features/thread/threadStore";
import { useThreadData } from "../features/thread/useThreadData";
import { t } from "../i18n/t";
import { ConversationPane } from "./ConversationPane";
import { APP_ROUTES, threadHref } from "./routes";
import { TopBar } from "./TopBar";
import { useMapPanel } from "./useMapPanel";
import { useThreadRecovery } from "./useThreadRecovery";
import "./app.css";

// The map rail (and its layout code) loads after the conversation; the rail's grid column is already reserved.
const MapRail = lazy(() =>
  import("../features/map/MapRail").then((module) => ({ default: module.MapRail })),
);

/** Drops the figure the learner was asking from. */
function cancelAsk(): void {
  threadStore.getState().setAskFrom(null);
}

/** The backdrop behind the open map on narrow screens; a click closes the map. */
function Scrim({ onClose }: { readonly onClose: () => void }): ReactNode {
  return (
    <button type="button" className="scrim" tabIndex={-1} aria-hidden="true" onClick={onClose} />
  );
}

/** The whole app: top bar, comprehension map beside the conversation, and the composer dock. */
export function AppShell(): ReactNode {
  useThreadRecovery();
  const data = useThreadData();
  const askFromId = useThreadStore((state) => state.askFromId);
  const { submit, status } = useConversation();
  const panel = useMapPanel();
  const blocks = useMemo(() => threadColumn(data), [data]);
  const nodes = useMemo(() => mapNodes(blocks), [blocks]);
  const open = openQuestion(blocks);
  const threadId = useStore(conversationStore, (state) => state.threadId);
  const pathItems = useMapPath(threadId, nodes.length);
  const path =
    threadId === null
      ? undefined
      : { items: pathItems, href: threadHref(APP_ROUTES.path, threadId) };
  const askFromNumber = askFromId === null ? null : (data.figures[askFromId]?.figNumber ?? null);

  // Asking from a figure wins; otherwise a waiting question takes the message as its answer.
  // A spoken turn takes the same route as a typed one and only adds the voice block.
  const send = (text: string, voiceTurn?: VoiceTurnInfo): void => {
    const voiceOption = voiceTurn === undefined ? {} : { voice: voiceTurn };
    if (askFromId === null && open !== null) {
      submit(text, { fromMomentId: open.momentId, role: "answer", ...voiceOption });
    } else {
      submit(text, { fromMomentId: askFromId, role: "message", ...voiceOption });
    }
    focusComposer();
  };
  const voice = useVoiceTurns({ items: data.items, onTurn: send });
  const pick = (text: string): void => {
    submit(text);
    focusComposer();
  };

  return (
    <div className="shell" data-map={panel.open ? "open" : "closed"}>
      <TopBar
        title={data.title || t("top.untitled")}
        mapOpen={panel.open}
        onToggleMap={panel.toggle}
      />
      <Suspense fallback={null}>
        <MapRail nodes={nodes} open={panel.open} onHide={panel.close} path={path} />
      </Suspense>
      {panel.open ? <Scrim onClose={panel.close} /> : null}
      <ConversationPane
        items={data.items}
        blocks={blocks}
        status={status}
        askFromNumber={askFromNumber}
        answering={open !== null && askFromId === null}
        onPick={pick}
        onSend={(text) => {
          send(text);
        }}
        onCancelAsk={cancelAsk}
        voice={voice}
      />
    </div>
  );
}
