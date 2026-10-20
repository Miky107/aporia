import type { StoreApi } from "zustand/vanilla";

import { DEFAULT_LOCALE } from "../../i18n/t";
import { apiToken } from "./api/authToken";
import { resolveStreamUrl } from "./api/streamUrl";
import type { ChatState } from "../chat/chatStore";
import type { MomentState } from "../moments/momentStore";
import type { TurnApi } from "./api";
import type { ConversationState } from "./conversation/conversationStore";
import type { UtteranceRequest } from "./contracts";

export interface SubmitDeps {
  readonly api: TurnApi;
  /** Opens the session stream and resolves when it is open. */
  readonly connect: (streamUrl: string) => Promise<void>;
  readonly conversation: StoreApi<ConversationState>;
  readonly chat: StoreApi<ChatState>;
  readonly moments: StoreApi<MomentState>;
}

const LEARNER_LANG = DEFAULT_LOCALE;

/**
 * Sends one learner text turn. Creates the thread and session on first use, opens
 * the stream before posting the turn so no tutor event is missed, and never rejects:
 * failures set the conversation status to "error".
 */
export async function submitLearnerTurn(text: string, deps: SubmitDeps): Promise<void> {
  deps.chat.getState().addUserMessage(text);
  deps.conversation.getState().setStatus("submitting");
  try {
    const threadId = await ensureThread(text, deps);
    const sessionId = await ensureSession(threadId, deps);
    await deps.api.postTurn(sessionId, buildUtterance(text, deps));
    deps.conversation.getState().setStatus("idle");
  } catch {
    deps.conversation.getState().setStatus("error");
  }
}

async function ensureThread(goal: string, deps: SubmitDeps): Promise<string> {
  const existing = deps.conversation.getState().threadId;
  if (existing !== null) {
    return existing;
  }
  const thread = await deps.api.createThread({ goal, lang: LEARNER_LANG });
  deps.conversation.getState().setThreadId(thread.id);
  return thread.id;
}

async function ensureSession(threadId: string, deps: SubmitDeps): Promise<string> {
  const existing = deps.conversation.getState().sessionId;
  if (existing !== null) {
    return existing;
  }
  const session = await deps.api.createSession(threadId);
  await deps.connect(resolveStreamUrl(session.streamUrl, apiToken));
  deps.conversation.getState().setSessionId(session.sessionId);
  return session.sessionId;
}

function buildUtterance(text: string, deps: SubmitDeps): UtteranceRequest {
  return {
    clientSeq: deps.conversation.getState().takeClientSeq(),
    modality: "text",
    text,
    lang: LEARNER_LANG,
    fromMomentId: deps.moments.getState().focusedId,
  };
}
