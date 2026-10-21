import type { ReactNode } from "react";

import { AccountMenu } from "../features/account";
import { BackIcon, BrandMark } from "../design-system/icons";
import { leaveForNewThread } from "../features/thread/useThreadList";
import { t } from "../i18n/t";
import { APP_ROUTES } from "./routes";
import "./page.css";

export interface PageFrameProps {
  readonly title: string;
  /** One calm line under the title. */
  readonly lead?: string;
  /** Where "back" goes; the conversation by default. */
  readonly backHref?: string;
  readonly width?: "text" | "wide";
  readonly children: ReactNode;
}

/** The frame of every page that is not the conversation: brand, a way back, one heading and one column. */
export function PageFrame({
  title,
  lead,
  backHref = APP_ROUTES.home,
  width = "text",
  children,
}: PageFrameProps): ReactNode {
  return (
    <div className="page">
      <header className="top page__top" data-tauri-drag-region>
        <a
          className="top__brand"
          href={APP_ROUTES.home}
          aria-label={t("page.home")}
          onClick={leaveForNewThread}
        >
          <BrandMark />
          <span aria-hidden="true">{t("top.brand")}</span>
        </a>
        <div className="page__actions">
          <a className="page__back" href={backHref}>
            <BackIcon />
            <span>{t("page.back")}</span>
          </a>
          <AccountMenu />
        </div>
      </header>
      <main className="page__main" data-width={width}>
        <h1 className="page__title">{title}</h1>
        {lead === undefined ? null : <p className="page__lead">{lead}</p>}
        {children}
      </main>
    </div>
  );
}

export interface PageStateProps {
  readonly kind: "loading" | "error" | "empty";
  readonly message: string;
  readonly onRetry?: () => void;
  readonly children?: ReactNode;
}

/** Loading, error and empty states share one calm block; loading is announced politely. */
export function PageState({ kind, message, onRetry, children }: PageStateProps): ReactNode {
  return (
    <div className="page-state" data-kind={kind} role={kind === "error" ? "alert" : "status"}>
      <p>{message}</p>
      {onRetry === undefined ? null : (
        <button type="button" className="page-state__retry" onClick={onRetry}>
          {t("page.retry")}
        </button>
      )}
      {children}
    </div>
  );
}
