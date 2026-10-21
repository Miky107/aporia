import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import type { ReviewPage } from "@aporia/core/generated";

import { APP_ROUTES, threadHref } from "../../app/routes";
import { PageState } from "../../app/PageFrame";
import { Button } from "../../design-system";
import { t } from "../../i18n/t";
import { formatDate } from "../../lib/format";
import { getReviewPage } from "./api/review";

type ReviewLine = ReviewPage["items"][number];

const PAGE_SIZE = 20;

type ListState =
  | { readonly kind: "loading" }
  | { readonly kind: "error" }
  | {
      readonly kind: "ready";
      readonly items: readonly ReviewLine[];
      readonly cursor: string | null;
      readonly more: "idle" | "loading";
    };

function useReviewLines(): {
  readonly state: ListState;
  readonly reload: () => void;
  readonly loadMore: () => void;
} {
  const [state, setState] = useState<ListState>({ kind: "loading" });
  const alive = useRef(true);
  const reload = useCallback(() => {
    setState({ kind: "loading" });
    getReviewPage({ limit: PAGE_SIZE }).then(
      (page) => {
        if (alive.current)
          setState({ kind: "ready", items: page.items, cursor: page.nextCursor, more: "idle" });
      },
      () => {
        if (alive.current) setState({ kind: "error" });
      },
    );
  }, []);
  const loadMore = useCallback(() => {
    if (state.kind !== "ready" || state.cursor === null) {
      return;
    }
    const { items, cursor } = state;
    setState({ ...state, more: "loading" });
    getReviewPage({ limit: PAGE_SIZE, cursor }).then(
      (page) => {
        if (alive.current)
          setState({
            kind: "ready",
            items: [...items, ...page.items],
            cursor: page.nextCursor,
            more: "idle",
          });
      },
      () => {
        if (alive.current) setState({ kind: "ready", items, cursor, more: "idle" });
      },
    );
  }, [state]);
  useEffect(() => {
    alive.current = true;
    reload();
    return () => {
      alive.current = false;
    };
  }, [reload]);
  return { state, reload, loadMore };
}

function Line({ line }: { readonly line: ReviewLine }): ReactNode {
  return (
    <li className="review-line">
      <p className="review-line__concept">{line.conceptLabel}</p>
      <p className="review-line__text">{line.text}</p>
      <p className="review-line__meta">
        <span>{t("review.list.due", { date: formatDate(line.dueAt) })}</span>
        <a className="review-line__open" href={threadHref(APP_ROUTES.notebook, line.threadId)}>
          {t("review.list.open")}
        </a>
      </p>
    </li>
  );
}

function Lines({
  state,
  loadMore,
}: {
  readonly state: Extract<ListState, { kind: "ready" }>;
  readonly loadMore: () => void;
}): ReactNode {
  return (
    <>
      <ul className="review-list">
        {state.items.map((line) => (
          <Line key={line.itemId} line={line} />
        ))}
      </ul>
      {state.cursor === null ? null : (
        <Button
          className="review-list__more"
          disabled={state.more === "loading"}
          onClick={loadMore}
        >
          {state.more === "loading" ? t("review.list.loadingMore") : t("review.list.more")}
        </Button>
      )}
    </>
  );
}

/** Every due prompt across threads (hidden when there are none), each linking to its thread's notebook. Dates only; nothing is ranked or scored. */
export function ReviewList(): ReactNode {
  const { state, reload, loadMore } = useReviewLines();
  // Nothing pending anywhere: the focus area above already says so and invites the next step.
  if (state.kind === "ready" && state.items.length === 0) {
    return null;
  }
  return (
    <section
      className="page-section"
      aria-labelledby="review-list-title"
      aria-busy={state.kind === "loading"}
    >
      <h2 id="review-list-title">{t("review.list.title")}</h2>
      <p className="page-section__lead">{t("review.list.lead")}</p>
      {state.kind === "loading" ? (
        <p className="review-list__empty" role="status">
          {t("review.loading")}
        </p>
      ) : null}
      {state.kind === "error" ? (
        <PageState kind="error" message={t("review.list.loadFailed")} onRetry={reload} />
      ) : null}
      {state.kind === "ready" ? <Lines state={state} loadMore={loadMore} /> : null}
    </section>
  );
}
