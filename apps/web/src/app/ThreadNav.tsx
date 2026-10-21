import type { ReactNode } from "react";

import { t } from "../i18n/t";
import { APP_ROUTES, threadHref } from "./routes";
import "./nav.css";

export interface ThreadNavProps {
  /** The open thread, or null before the first message. */
  readonly threadId: string | null;
  readonly reviewDue: number | null;
}

/** Where else to go: this thread's notebook and path, then the places that span every thread. */
export function ThreadNav({ threadId, reviewDue }: ThreadNavProps): ReactNode {
  const due = reviewDue !== null && reviewDue > 0 ? reviewDue : null;
  return (
    <nav className="tnav" aria-label={t("nav.label")}>
      <p className="tnav__label">{t("nav.thisThread")}</p>
      {threadId === null ? (
        <p className="tnav__none">{t("nav.noThread")}</p>
      ) : (
        <ul>
          <li>
            <a href={threadHref(APP_ROUTES.notebook, threadId)}>{t("nav.notebook")}</a>
          </li>
          <li>
            <a href={threadHref(APP_ROUTES.path, threadId)}>{t("nav.path")}</a>
          </li>
        </ul>
      )}
      <p className="tnav__label">{t("nav.everywhere")}</p>
      <ul>
        <li>
          <a
            href={APP_ROUTES.review}
            aria-label={due === null ? undefined : t("nav.reviewDue", { n: due })}
          >
            {t("nav.review")}
            {due === null ? null : (
              <span className="tnav__count" aria-hidden="true">
                {due}
              </span>
            )}
          </a>
        </li>
        <li>
          <a href={APP_ROUTES.library}>{t("nav.library")}</a>
        </li>
      </ul>
    </nav>
  );
}
