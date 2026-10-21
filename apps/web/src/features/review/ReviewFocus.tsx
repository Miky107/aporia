import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent, SyntheticEvent, ReactNode, RefObject } from "react";

import { APP_ROUTES } from "../../app/routes";
import { Button } from "../../design-system";
import { MicIcon } from "../../design-system/icons";
import { t, UI_LOCALE } from "../../i18n/t";
import { formatDate } from "../../lib/format";
import type { RepliedAnswer, ReviewFlow } from "./reviewFlow";
import { useDictation } from "./useDictation";

type PromptFlow = Extract<ReviewFlow, { kind: "prompt" }>;

export interface ReviewFocusProps {
  readonly flow: PromptFlow;
  readonly onSend: (answer: string) => void;
  readonly onAgain: () => void;
  readonly onNext: () => void;
}

/** Appends dictated text to what is already typed, with one space between. */
export function appendText(current: string, heard: string): string {
  const text = heard.trim();
  if (text === "") {
    return current;
  }
  return current.trim() === "" ? text : `${current.trimEnd()} ${text}`;
}

/** What the reply's mode means for the person, in plain words and without any judgement of the answer. */
function hintOf(replied: RepliedAnswer): string {
  const date = formatDate(replied.nextDueAt);
  switch (replied.mode) {
    case "clarify":
      return t("review.reply.again");
    case "move_on":
      return t("review.reply.moveOn", { date });
    case "follow_up":
      return t("review.reply.later", { date });
  }
}

function ReplyNote({
  replied,
  actionRef,
  onAgain,
  onNext,
}: {
  readonly replied: RepliedAnswer;
  readonly actionRef: RefObject<HTMLButtonElement | null>;
  readonly onAgain: () => void;
  readonly onNext: () => void;
}): ReactNode {
  const again = replied.step === "again";
  return (
    <div className="review-reply">
      <p className="review-reply__label">{t("review.answer.yours")}</p>
      <p className="review-reply__yours">{replied.answer}</p>
      <p className="review-reply__label">
        {again ? t("review.reply.clarifyLabel") : t("review.reply.label")}
      </p>
      <p className="review-reply__note">{replied.reply}</p>
      <p className="review-reply__hint">{hintOf(replied)}</p>
      <div className="review-actions">
        {replied.mode === "move_on" ? (
          <a className="review-line__open" href={APP_ROUTES.home}>
            {t("review.reply.backToThread")}
          </a>
        ) : null}
        <Button ref={actionRef} variant="primary" onClick={again ? onAgain : onNext}>
          {again ? t("review.action.again") : t("review.action.next")}
        </Button>
      </div>
    </div>
  );
}

/** While the person answers a clarifying question, the question stays in view above the form. */
function ClarifyingQuestion({ replied }: { readonly replied: RepliedAnswer | null }): ReactNode {
  if (replied?.mode !== "clarify") {
    return null;
  }
  return (
    <div className="review-reply">
      <p className="review-reply__label">{t("review.reply.clarifyLabel")}</p>
      <p className="review-reply__note">{replied.reply}</p>
    </div>
  );
}

/** Dictation for an answer box: each piece heard goes to `onText`, with a quiet status line. */
export function DictateButton({
  onText,
  disabled,
}: {
  readonly onText: (text: string) => void;
  readonly disabled: boolean;
}): ReactNode {
  const dictation = useDictation({ lang: UI_LOCALE, onText });
  const listening = dictation.state === "listening";
  return (
    <>
      <Button
        className="review-dictate"
        aria-pressed={listening}
        disabled={disabled || dictation.state === "transcribing"}
        onClick={dictation.toggle}
      >
        <MicIcon />
        <span>{listening ? t("review.dictate.stop") : t("review.dictate.start")}</span>
      </Button>
      <p className="review-form__status" role="status">
        {dictation.state === "listening" ? t("review.dictate.listening") : null}
        {dictation.state === "transcribing" ? t("review.dictate.transcribing") : null}
        {dictation.error === null ? null : t(`voice.error.${dictation.error}`)}
      </p>
    </>
  );
}

function AnswerLabel({
  fieldId,
  hintId,
}: {
  readonly fieldId: string;
  readonly hintId: string;
}): ReactNode {
  return (
    <>
      <label className="review-form__label" htmlFor={fieldId}>
        {t("review.answer.label")}
      </label>
      <p className="review-form__hint" id={hintId}>
        {t("review.answer.hint")}
      </p>
    </>
  );
}

function AnswerError({ error }: { readonly error: PromptFlow["error"] }): ReactNode {
  if (error === null) {
    return null;
  }
  return (
    <p className="review-form__error" role="alert">
      {t(error)}
    </p>
  );
}

function AnswerForm({
  flow,
  fieldRef,
  onSend,
}: {
  readonly flow: PromptFlow;
  readonly fieldRef: RefObject<HTMLTextAreaElement | null>;
  readonly onSend: (answer: string) => void;
}): ReactNode {
  const [answer, setAnswer] = useState("");
  const fieldId = useId();
  const hintId = useId();
  const sending = flow.phase === "sending";
  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    onSend(answer);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      onSend(answer);
    }
  };
  return (
    <form className="review-form" onSubmit={submit}>
      <AnswerLabel fieldId={fieldId} hintId={hintId} />
      <textarea
        ref={fieldRef}
        id={fieldId}
        className="review-form__field"
        aria-describedby={hintId}
        rows={4}
        maxLength={4000}
        value={answer}
        readOnly={sending}
        onChange={(event) => {
          setAnswer(event.target.value);
        }}
        onKeyDown={onKeyDown}
      />
      <AnswerError error={flow.error} />
      <div className="review-actions">
        <DictateButton
          disabled={sending}
          onText={(heard) => {
            setAnswer((current) => appendText(current, heard));
          }}
        />
        <Button type="submit" variant="primary" disabled={sending || answer.trim() === ""}>
          {sending ? t("review.answer.sending") : t("review.answer.send")}
        </Button>
      </div>
    </form>
  );
}

/** One prompt at a time: the question, the person's words, then a note to go further and the next step. */
export function ReviewFocus({ flow, onSend, onAgain, onNext }: ReviewFocusProps): ReactNode {
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  const reply = flow.phase === "replied" ? flow.replied : null;
  const replied = reply !== null;
  useEffect(() => {
    if (replied) {
      actionRef.current?.focus();
    } else if (flow.phase === "answering" && flow.replied !== null) {
      fieldRef.current?.focus();
    }
  }, [replied, flow.phase, flow.replied]);
  return (
    <section className="page-section review-focus" aria-labelledby="review-prompt">
      <p className="review-focus__eyebrow">
        {t("review.prompt.concept", { concept: flow.prompt.conceptLabel })}
      </p>
      <h2 className="review-focus__prompt" id="review-prompt" tabIndex={-1}>
        {flow.prompt.text}
      </h2>
      <div aria-live="polite">
        {reply === null ? null : (
          <ReplyNote replied={reply} actionRef={actionRef} onAgain={onAgain} onNext={onNext} />
        )}
      </div>
      {replied ? null : <ClarifyingQuestion replied={flow.replied} />}
      {replied ? null : (
        <AnswerForm key={flow.prompt.itemId} flow={flow} fieldRef={fieldRef} onSend={onSend} />
      )}
    </section>
  );
}
