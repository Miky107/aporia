import { useId, useState } from "react";
import type { KeyboardEvent, ReactNode, RefObject, SyntheticEvent } from "react";

import { Button } from "../../design-system";
import { t } from "../../i18n/t";
import type { AttemptInput } from "./api/review";
import type { ChallengeFlow } from "./challengeFlow";
import { appendText, DictateButton } from "./ReviewFocus";

export interface ChallengeFormProps {
  readonly flow: ChallengeFlow;
  readonly fieldRef: RefObject<HTMLTextAreaElement | null>;
  readonly onSend: (answer: string, input: AttemptInput) => void;
}

function FormError({ error }: { readonly error: ChallengeFlow["error"] }): ReactNode {
  if (error === null) {
    return null;
  }
  return (
    <p className="review-form__error" role="alert">
      {t(error)}
    </p>
  );
}

/** The person's own way through a challenge, typed or dictated. Dictated words are sent as voice input. */
export function ChallengeForm({ flow, fieldRef, onSend }: ChallengeFormProps): ReactNode {
  const [answer, setAnswer] = useState("");
  const [dictated, setDictated] = useState(false);
  const fieldId = useId();
  const hintId = useId();
  const sending = flow.phase === "sending";
  const send = (): void => {
    onSend(answer, dictated ? "voice" : "text");
  };
  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    send();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      send();
    }
  };
  return (
    <form className="review-form" onSubmit={submit}>
      <label className="review-form__label" htmlFor={fieldId}>
        {t("review.challenge.answer.label")}
      </label>
      <p className="review-form__hint" id={hintId}>
        {t("review.challenge.answer.hint")}
      </p>
      <textarea
        ref={fieldRef}
        id={fieldId}
        className="review-form__field"
        aria-describedby={hintId}
        rows={5}
        maxLength={2000}
        value={answer}
        readOnly={sending}
        onChange={(event) => {
          setAnswer(event.target.value);
          if (event.target.value.trim() === "") setDictated(false);
        }}
        onKeyDown={onKeyDown}
      />
      <FormError error={flow.error} />
      <div className="review-actions">
        <DictateButton
          disabled={sending}
          onText={(heard) => {
            setDictated(true);
            setAnswer((current) => appendText(current, heard));
          }}
        />
        <Button type="submit" variant="primary" disabled={sending || answer.trim() === ""}>
          {sending ? t("review.challenge.answer.sending") : t("review.challenge.answer.send")}
        </Button>
      </div>
    </form>
  );
}
