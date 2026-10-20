import type { ReactNode } from "react";

import { t } from "../../i18n/t";
import { MomentCard } from "./MomentCard";
import { TutorMessage } from "./TutorMessage";
import { UserMessage } from "./UserMessage";
import type { ChatItem } from "./chatModel";
import "./chat.css";

export interface MessageListProps {
  readonly items: readonly ChatItem[];
  readonly onOpenMoment: (momentId: string) => void;
}

/** Conversation log. role="log" makes tutor text announced politely as it arrives. */
export function MessageList({ items, onOpenMoment }: MessageListProps): ReactNode {
  return (
    <div role="log" aria-label={t("chat.label")} aria-live="polite" className="message-list">
      <ul>
        {items.map((item) => (
          <ChatItemView key={item.id} item={item} onOpenMoment={onOpenMoment} />
        ))}
      </ul>
    </div>
  );
}

interface ChatItemViewProps {
  readonly item: ChatItem;
  readonly onOpenMoment: (momentId: string) => void;
}

function ChatItemView({ item, onOpenMoment }: ChatItemViewProps): ReactNode {
  switch (item.kind) {
    case "user":
      return <UserMessage text={item.text} />;
    case "tutor":
      return <TutorMessage text={item.text} />;
    case "moment":
      return (
        <MomentCard
          figNumber={item.figNumber}
          title={item.title}
          onOpen={() => {
            onOpenMoment(item.momentId);
          }}
        />
      );
  }
}
