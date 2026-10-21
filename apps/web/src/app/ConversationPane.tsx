import type { ReactNode } from "react";

import { Composer } from "../features/composer/Composer";
import { ExamplePrompts, FirstUsePage } from "../features/first-use/FirstUsePage";
import type { ConversationStatus } from "../features/session/conversation/conversationStore";
import type { UseVoice } from "../features/voice/useVoice";
import { ThreadColumn } from "../features/scenes/ThreadColumn";
import { StanceHint } from "../features/thread/StanceHint";
import { latestFinishedTutor } from "../features/thread/latestTutorText";
import type { ColumnBlock } from "../features/thread/threadScenes";
import type { ThreadItem } from "../features/thread/threadTypes";
import { t } from "../i18n/t";
import { VisuallyHidden } from "../design-system";
import { ConnectionStatus } from "./ConnectionStatus";

export interface ConversationPaneProps {
  readonly items: readonly ThreadItem[];
  readonly blocks: readonly ColumnBlock[];
  readonly status: ConversationStatus;
  readonly askFromNumber: number | null;
  readonly answering: boolean;
  readonly onPick: (text: string) => void;
  readonly onSend: (text: string) => void;
  readonly onCancelAsk: () => void;
  readonly voice?: Pick<UseVoice, "phase" | "hearing" | "error" | "start" | "stop">;
}

/**
 * The main column: the thread or the empty state, the error notice, and the composer dock. The dock keeps its place
 * in the tree in both states, so the composer is not remounted (and keeps focus) when the first message lands; CSS
 * pins it to the bottom of a thread and centres it, with the starting points under it, on an empty one.
 */
export function ConversationPane(props: ConversationPaneProps): ReactNode {
  const { items, status, askFromNumber, answering, onSend, onCancelAsk } = props;
  const empty = items.length === 0;
  return (
    <main className="col" data-empty={empty ? "" : undefined}>
      <ConnectionStatus />
      <VisuallyHidden live="polite">{latestFinishedTutor(items)?.text ?? ""}</VisuallyHidden>
      {empty ? null : <StanceHint />}
      {empty ? <FirstUsePage /> : <ThreadColumn blocks={props.blocks} />}
      {status === "error" ? (
        <p role="alert" className="col__alert">
          {t("error.submit")}
        </p>
      ) : null}
      <div className="dock">
        <Composer
          askFromNumber={askFromNumber}
          answering={answering}
          onSend={onSend}
          onCancelAsk={onCancelAsk}
          {...(props.voice === undefined ? {} : { voice: props.voice })}
        />
        {empty ? <ExamplePrompts onPick={props.onPick} /> : null}
      </div>
    </main>
  );
}
