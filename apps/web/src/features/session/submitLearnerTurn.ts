import type { StoreApi } from "zustand/vanilla";

import { resolveStreamUrl } from "./api/streamUrl";
import type { TurnApi } from "./api";
import type { ConversationState } from "./conversation/conversationStore";
import type { UtteranceRequest } from "./contracts";
import { threadLang } from "../thread/threadLang";
import type { ThreadState } from "../thread/threadStore";
import type { LearnerInput } from "../thread/threadTypes";
import { buildVoiceUtterance } from "../voice/turn";

export interface SubmitDeps {
  readonly api: TurnApi;
  /** Opens the session stream at the resolved URL and resolves when it is open. */
  readonly connect: (streamUrl: string) => Promise<void>;
  readonly conversation: StoreApi<ConversationState>;
  readonly thread: StoreApi<ThreadState>;
}

export interface SubmitOptions {
  /** The figure this message answers ("answer") or asks about ("message"). */
  readonly fromMomentId?: string | null;
  readonly role?: LearnerInput["role"];
  /** Present when the turn was spoken: it is sent as modality "voice" with this block (ADR-040). */
  readonly voice?: VoiceTurnInfo;
}

export interface VoiceTurnInfo {
  readonly interrupted: boolean;
  readonly sttConfidence?: number | undefined;
}

/**
 * Sends one learner text turn. Creates the thread and session on first use, opens
 * the stream before posting the turn so no tutor event is missed, and never rejects:
 * failures set the conversation status to "error".
 */
export async function submitLearnerTurn(
  text: string,
  options: SubmitOptions,
  deps: SubmitDeps,
): Promise<void> {
  const message = text.trim();
  if (message === "") {
    return;
  }
  const fromMomentId = options.fromMomentId ?? null;
  deps.thread
    .getState()
    .addLearnerMessage({ text: message, fromMomentId, role: options.role ?? "message" });
  deps.thread.getState().setAskFrom(null);
  deps.conversation.getState().setStatus("submitting");
  const lang = threadLang(deps.thread.getState().items);
  try {
    const threadId = await ensureThread(message, lang, deps);
    const sessionId = await ensureSession(threadId, deps);
    await deps.api.postTurn(
      sessionId,
      buildUtterance({ text: message, fromMomentId, lang, voice: options.voice }, deps),
    );
    deps.conversation.getState().setStatus("idle");
  } catch {
    deps.conversation.getState().setStatus("error");
  }
}

async function ensureThread(goal: string, lang: string, deps: SubmitDeps): Promise<string> {
  const existing = deps.conversation.getState().threadId;
  if (existing !== null) {
    return existing;
  }
  const thread = await deps.api.createThread({ goal, lang });
  deps.conversation.getState().setThreadId(thread.id);
  return thread.id;
}

async function ensureSession(threadId: string, deps: SubmitDeps): Promise<string> {
  const existing = deps.conversation.getState().sessionId;
  if (existing !== null) {
    return existing;
  }
  const session = await deps.api.createSession(threadId);
  deps.conversation.getState().setStreamUrl(session.streamUrl);
  await deps.connect(resolveStreamUrl(session.streamUrl));
  deps.conversation.getState().setSessionId(session.sessionId);
  return session.sessionId;
}

interface UtteranceInput {
  readonly text: string;
  readonly fromMomentId: string | null;
  readonly lang: string;
  readonly voice: VoiceTurnInfo | undefined;
}

function buildUtterance(input: UtteranceInput, deps: SubmitDeps): UtteranceRequest {
  const clientSeq = deps.conversation.getState().takeClientSeq();
  if (input.voice !== undefined) {
    return buildVoiceUtterance({ ...input, clientSeq, ...input.voice });
  }
  return {
    clientSeq,
    modality: "text",
    text: input.text,
    lang: input.lang,
    fromMomentId: input.fromMomentId,
  };
}
