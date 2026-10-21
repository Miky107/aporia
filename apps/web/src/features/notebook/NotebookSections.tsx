import type { ReactNode } from "react";
import type { Notebook } from "@aporia/core/generated";

import { APP_ROUTES } from "../../app/routes";
import { Button, VisuallyHidden } from "../../design-system";
import { t } from "../../i18n/t";
import { formatDate } from "../../lib/format";
import type { MomentRef } from "./api/moments";
import type { Explanation } from "./useNotebook";

type Pinned = Notebook["discovered"][number];
type Pending = Notebook["pending"][number];
type ToReview = Notebook["toReview"][number];

interface SectionProps {
  readonly id: string;
  readonly heading: string;
  readonly children: ReactNode;
}

function Section({ id, heading, children }: SectionProps): ReactNode {
  return (
    <section className="page-section notebook__section" aria-labelledby={id}>
      <h2 id={id}>{heading}</h2>
      {children}
    </section>
  );
}

function Empty({ text }: { readonly text: string }): ReactNode {
  return <p className="notebook__empty">{text}</p>;
}

function FigLabel({ n }: { readonly n: number | null | undefined }): ReactNode {
  return n === undefined || n === null ? null : (
    <span className="notebook__fig">{t("notebook.fig", { n })}</span>
  );
}

interface MoreProps {
  readonly label: string;
  readonly busy: boolean;
  readonly onMore: () => void;
}

function MoreButton({ label, busy, onMore }: MoreProps): ReactNode {
  return (
    <Button className="notebook__more" onClick={onMore} disabled={busy} aria-busy={busy}>
      {label}
    </Button>
  );
}

export function SummarySection({ summary }: { readonly summary: Notebook["summary"] }): ReactNode {
  return (
    <Section id="nb-summary" heading={t("notebook.summary.heading")}>
      {summary === null ? (
        <Empty text={t("notebook.summary.pending")} />
      ) : (
        <>
          <p className="notebook__summary" lang={summary.lang}>
            {summary.text}
          </p>
          <p className="notebook__meta">
            {t("notebook.summary.updated", { date: formatDate(summary.updatedAt) })}
          </p>
        </>
      )}
    </Section>
  );
}

interface PinnedProps {
  readonly items: readonly Pinned[];
  /** Where a figure link goes; null when the conversation cannot open this thread from a link. */
  readonly conversationHref: string | null;
}

export function PinnedSection({ items, conversationHref }: PinnedProps): ReactNode {
  return (
    <Section id="nb-pinned" heading={t("notebook.pinned.heading")}>
      {items.length === 0 ? (
        <Empty text={t("notebook.pinned.empty")} />
      ) : (
        <ul className="notebook__list">
          {items.map((item, index) => (
            <li
              key={item.nodeId ?? item.momentId ?? `pin-${String(index)}`}
              className="notebook__item"
            >
              <FigLabel n={item.figNumber} />
              <span className="notebook__text">{item.text}</span>
            </li>
          ))}
        </ul>
      )}
      {items.length > 0 && conversationHref !== null ? (
        <a className="notebook__link" href={conversationHref}>
          {t("notebook.pinned.open")}
        </a>
      ) : null}
    </Section>
  );
}

interface ExplanationsProps {
  readonly items: readonly Explanation[];
  readonly hasMore: boolean;
  readonly busy: boolean;
  readonly onMore: () => void;
}

export function ExplanationsSection({
  items,
  hasMore,
  busy,
  onMore,
}: ExplanationsProps): ReactNode {
  return (
    <Section id="nb-explanations" heading={t("notebook.explanations.heading")}>
      {items.length === 0 ? (
        <Empty text={t("notebook.explanations.empty")} />
      ) : (
        <ul className="notebook__list">
          {items.map((item) => (
            <li key={item.id} className="notebook__item notebook__item--quote">
              <blockquote className="notebook__quote">{item.text}</blockquote>
              <p className="notebook__meta">
                <FigLabel n={item.figNumber} />
                <time dateTime={item.createdAt}>{formatDate(item.createdAt)}</time>
              </p>
            </li>
          ))}
        </ul>
      )}
      {hasMore ? (
        <MoreButton label={t("notebook.explanations.more")} busy={busy} onMore={onMore} />
      ) : null}
      <VisuallyHidden live="polite">
        {busy ? t("notebook.explanations.loadingMore") : ""}
      </VisuallyHidden>
    </Section>
  );
}

/** Questions already worked through stay in the list, quieter, so the open ones read first. */
export function PendingSection({ items }: { readonly items: readonly Pending[] }): ReactNode {
  return (
    <Section id="nb-pending" heading={t("notebook.pending.heading")}>
      {items.length === 0 ? (
        <Empty text={t("notebook.pending.empty")} />
      ) : (
        <ul className="notebook__list">
          {items.map((item, index) => (
            <li
              key={item.nodeId ?? `pending-${String(index)}`}
              className={item.closed ? "notebook__item notebook__item--closed" : "notebook__item"}
            >
              <span className="notebook__text">{item.text}</span>
              {item.closed ? <VisuallyHidden>{t("notebook.pending.closed")}</VisuallyHidden> : null}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

export function ReviewSection({ items }: { readonly items: readonly ToReview[] }): ReactNode {
  return (
    <Section id="nb-review" heading={t("notebook.review.heading")}>
      {items.length === 0 ? (
        <Empty text={t("notebook.review.empty")} />
      ) : (
        <>
          <ul className="notebook__list">
            {items.map((item) => (
              <li key={item.itemId} className="notebook__item">
                <span className="notebook__text">{item.conceptLabel ?? item.text}</span>
                <span className="notebook__meta">
                  {t("notebook.review.due", { date: formatDate(item.dueAt) })}
                </span>
              </li>
            ))}
          </ul>
          <a className="notebook__link" href={APP_ROUTES.review}>
            {t("notebook.review.go")}
          </a>
        </>
      )}
    </Section>
  );
}

interface FiguresProps {
  readonly moments: readonly MomentRef[];
  readonly hasMore: boolean;
  readonly busy: boolean;
  readonly onMore: () => void;
}

export function FiguresSection({ moments, hasMore, busy, onMore }: FiguresProps): ReactNode {
  return (
    <Section id="nb-figures" heading={t("notebook.figures.heading")}>
      {moments.length === 0 ? (
        <Empty text={t("notebook.figures.empty")} />
      ) : (
        <ol className="notebook__list">
          {moments.map((moment) => (
            <li key={moment.id} className="notebook__item">
              <FigLabel n={moment.figNumber} />
              <span className="notebook__text">{moment.title}</span>
              {moment.pinnedName === null ? null : (
                <span className="notebook__meta">
                  {t("notebook.figures.pinnedAs", { name: moment.pinnedName })}
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
      {hasMore ? (
        <MoreButton label={t("notebook.figures.more")} busy={busy} onMore={onMore} />
      ) : null}
    </Section>
  );
}
