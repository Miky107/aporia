import { useEffect, useRef } from "react";
import type { ReactNode, RefObject } from "react";

import { Button } from "../../design-system";
import type { MessageKey } from "../../i18n/en";
import { t } from "../../i18n/t";
import { formatDate } from "../../lib/format";
import type { AttemptInput } from "./api/review";
import { ChallengeForm } from "./ChallengeForm";
import type { ChallengeFlow, ChallengeReply } from "./challengeFlow";
import { guidedHref } from "./guidedHref";

export interface ChallengeFocusProps {
  readonly flow: ChallengeFlow;
  readonly onSend: (answer: string, input: AttemptInput) => void;
  readonly onContinue: () => void;
}

/** A short line that sets the scene for the challenge, by the kind of problem it is. */
const LEAD: Readonly<Record<ChallengeFlow["challenge"]["frame"], MessageKey>> = {
  problem: "review.challenge.lead.problem",
  design_constraint: "review.challenge.lead.design_constraint",
  test_design: "review.challenge.lead.test_design",
  fault_diagnosis: "review.challenge.lead.fault_diagnosis",
};

/** Offered when the person was stuck: go back over the idea together, in its thread. */
function GuidedLink({ guided }: { readonly guided: ChallengeReply["guided"] }): ReactNode {
  if (guided === null) {
    return null;
  }
  return (
    <a className="review-line__open" href={guidedHref(guided.threadId)}>
      {t("review.challenge.guided", { concept: guided.conceptLabel })}
    </a>
  );
}

/** After an attempt: the person's words, Aporia's reply, maybe a way back to the idea, and a way to continue. */
function ChallengeReplyNote({
  replied,
  actionRef,
  onContinue,
}: {
  readonly replied: ChallengeReply;
  readonly actionRef: RefObject<HTMLButtonElement | null>;
  readonly onContinue: () => void;
}): ReactNode {
  return (
    <div className="review-reply">
      <p className="review-reply__label">{t("review.answer.yours")}</p>
      <p className="review-reply__yours">{replied.answer}</p>
      <p className="review-reply__label">{t("review.challenge.reply.label")}</p>
      <p className="review-reply__note">{replied.reply}</p>
      <p className="review-reply__hint">
        {t("review.challenge.reply.later", { date: formatDate(replied.nextDueAt) })}
      </p>
      <div className="review-actions">
        <GuidedLink guided={replied.guided} />
        <Button ref={actionRef} variant="primary" onClick={onContinue}>
          {t("review.challenge.continue")}
        </Button>
      </div>
    </div>
  );
}

/** After a clarifying reply, the question stays in view above the open answer box. */
function ClarifyNote({ replied }: { readonly replied: ChallengeReply | null }): ReactNode {
  if (replied?.mode !== "clarify") {
    return null;
  }
  return (
    <div className="review-reply">
      <p className="review-reply__label">{t("review.challenge.reply.clarifyLabel")}</p>
      <p className="review-reply__note">{replied.reply}</p>
      <p className="review-reply__hint">{t("review.challenge.reply.tryAgain")}</p>
      {replied.guided === null ? null : (
        <p className="review-reply__hint">
          <GuidedLink guided={replied.guided} />
        </p>
      )}
    </div>
  );
}

/**
 * A challenge Aporia proposes on an idea the person already worked: the problem as prose and their own way through it.
 * No hints, timers or verdicts; the reply says what to look at next.
 */
export function ChallengeFocus({ flow, onSend, onContinue }: ChallengeFocusProps): ReactNode {
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  const { challenge } = flow;
  const done = flow.phase === "replied" && flow.replied !== null ? flow.replied : null;
  useEffect(() => {
    if (done !== null) {
      actionRef.current?.focus();
    } else if (flow.tries > 0) {
      fieldRef.current?.focus();
    }
  }, [done, flow.tries]);
  return (
    <section
      className="page-section review-focus review-challenge"
      aria-labelledby="review-challenge"
    >
      <p className="review-focus__eyebrow">
        {t("review.challenge.eyebrow", { concept: challenge.conceptLabel })}
      </p>
      <h2 className="review-focus__prompt" id="review-challenge" tabIndex={-1}>
        {t(LEAD[challenge.frame])}
      </h2>
      <p className="review-challenge__problem">{challenge.problem}</p>
      <div aria-live="polite">
        {done === null ? (
          <ClarifyNote replied={flow.replied} />
        ) : (
          <ChallengeReplyNote replied={done} actionRef={actionRef} onContinue={onContinue} />
        )}
      </div>
      {done === null ? (
        <ChallengeForm
          key={`${challenge.challengeId}-${String(flow.tries)}`}
          flow={flow}
          fieldRef={fieldRef}
          onSend={onSend}
        />
      ) : null}
    </section>
  );
}
