import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

import { PageFrame, PageState } from "../../app/PageFrame";
import { APP_ROUTES } from "../../app/routes";
import { t } from "../../i18n/t";
import { formatDate } from "../../lib/format";
import { ChallengeFocus } from "./ChallengeFocus";
import { ReviewFocus } from "./ReviewFocus";
import { ReviewList } from "./ReviewList";
import { useReviewFlow } from "./useReviewFlow";
import type { ReviewFlow } from "./reviewFlow";
import "./review.css";

/** Where focus goes once the next item has loaded: its heading, or the status line. */
function focusTargetOf(kind: ReviewFlow["kind"]): string {
  if (kind === "prompt") return "review-prompt";
  return kind === "challenge" ? "review-challenge" : "review-focus-status";
}

function NoneDue({ nextDueAt }: { readonly nextDueAt: string | null }): ReactNode {
  return (
    <section className="page-section review-none" role="status">
      <h2>{t("review.none.title")}</h2>
      <p className="page-section__lead">
        {nextDueAt === null
          ? t("review.none.empty")
          : t("review.none.next", { date: formatDate(nextDueAt) })}
      </p>
      <a className="review-none__cta" href={APP_ROUTES.home}>
        {t("review.none.cta")}
      </a>
    </section>
  );
}

/** /review: one prompt or challenge at a time over what the person worked through, then everything due across threads. */
export function ReviewPage(): ReactNode {
  const { flow, nextDueAt, load, send, again } = useReviewFlow();
  const movedOn = useRef(false);
  const next = (): void => {
    movedOn.current = true;
    load();
  };
  useEffect(() => {
    if (movedOn.current && flow.kind !== "loading") {
      movedOn.current = false;
      document.getElementById(focusTargetOf(flow.kind))?.focus();
    }
  }, [flow.kind]);
  return (
    <PageFrame title={t("review.title")} lead={t("review.lead")}>
      <div id="review-focus-status" tabIndex={-1} className="review-anchor">
        {flow.kind === "loading" ? (
          <PageState kind="loading" message={t("review.loading")} />
        ) : null}
        {flow.kind === "error" ? (
          <PageState kind="error" message={t("review.loadFailed")} onRetry={load} />
        ) : null}
        {flow.kind === "none" ? <NoneDue nextDueAt={nextDueAt} /> : null}
      </div>
      {flow.kind === "prompt" ? (
        <ReviewFocus flow={flow} onSend={send} onAgain={again} onNext={next} />
      ) : null}
      {flow.kind === "challenge" ? (
        <ChallengeFocus flow={flow} onSend={send} onContinue={next} />
      ) : null}
      <ReviewList />
    </PageFrame>
  );
}
