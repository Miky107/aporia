import { useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode, RefObject, SyntheticEvent } from "react";

import { Button } from "../../design-system";
import { SendIcon } from "../../design-system/icons";
import { t } from "../../i18n/t";
import { MicButton } from "../voice/MicButton";
import { VoiceStatus } from "../voice/VoiceStatus";
import type { UseVoice } from "../voice/useVoice";
import { AskBanner } from "./AskBanner";
import { COMPOSER_INPUT_ID } from "./composerFocus";
import "./composer.css";

/** Tallest the box grows before it scrolls, so the figure stays in view. */
const MAX_INPUT_HEIGHT = 160;

export interface ComposerProps {
  /** The number of the figure the next message is about, or null for a general message. */
  readonly askFromNumber: number | null;
  /** A question is waiting; the next message answers it. */
  readonly answering: boolean;
  readonly onSend: (text: string) => void;
  readonly onCancelAsk: () => void;
  /** The voice session. Omitted, the composer is text only. */
  readonly voice?: Pick<UseVoice, "phase" | "hearing" | "error" | "start" | "stop">;
}

function placeholder(askFromNumber: number | null, answering: boolean): string {
  if (askFromNumber !== null) {
    return t("composer.askPlaceholder", { n: askFromNumber });
  }
  return t(answering ? "composer.answerPlaceholder" : "composer.placeholder");
}

function composerMode(askFromNumber: number | null, answering: boolean): string {
  if (askFromNumber !== null) return "ask";
  return answering ? "answer" : "message";
}

/** Fits the box to its text, up to the tallest it may grow, whenever the draft changes. */
function useAutoGrow(input: RefObject<HTMLTextAreaElement | null>, draft: string): void {
  useLayoutEffect(() => {
    const element = input.current;
    if (element === null) return;
    element.style.height = "auto";
    element.style.height = `${String(Math.min(element.scrollHeight, MAX_INPUT_HEIGHT))}px`;
  }, [input, draft]);
}

function SendButton({ disabled }: { readonly disabled: boolean }): ReactNode {
  return (
    <Button type="submit" variant="primary" className="composer__send" disabled={disabled}>
      <SendIcon />
      <span className="visually-hidden">{t("composer.send")}</span>
    </Button>
  );
}

/**
 * The one place to write, at the bottom of the column. It answers the open question, asks from a figure, or just talks;
 * the placeholder says which. Enter sends, Shift+Enter starts a new line, and empty messages are not sent.
 */
export function Composer({
  askFromNumber,
  answering,
  onSend,
  onCancelAsk,
  voice,
}: ComposerProps): ReactNode {
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);

  useAutoGrow(input, draft);

  const send = (): void => {
    const text = draft.trim();
    if (text === "") return;
    setDraft("");
    onSend(text);
  };
  const submit = (event: SyntheticEvent<HTMLFormElement>): void => {
    event.preventDefault();
    send();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
  };

  return (
    <div className="composer" data-mode={composerMode(askFromNumber, answering)}>
      {askFromNumber !== null ? (
        <AskBanner figNumber={askFromNumber} onCancel={onCancelAsk} />
      ) : null}
      {voice !== undefined && (voice.phase !== "idle" || voice.error !== null) ? (
        <VoiceStatus phase={voice.phase} hearing={voice.hearing} error={voice.error} />
      ) : null}
      <form className="composer__box" autoComplete="off" onSubmit={submit}>
        <label className="visually-hidden" htmlFor={COMPOSER_INPUT_ID}>
          {t("composer.label")}
        </label>
        <textarea
          ref={input}
          id={COMPOSER_INPUT_ID}
          className="composer__input"
          rows={1}
          value={draft}
          placeholder={placeholder(askFromNumber, answering)}
          onKeyDown={onKeyDown}
          onChange={(event) => {
            setDraft(event.target.value);
          }}
        />
        {voice === undefined ? null : (
          <MicButton phase={voice.phase} onStart={voice.start} onStop={voice.stop} />
        )}
        <SendButton disabled={draft.trim() === ""} />
      </form>
    </div>
  );
}
