import type { ReactNode } from "react";

import { BrandMark, MapIcon } from "../design-system/icons";
import { AccountMenu } from "../features/account";
import { useReviewDue } from "../features/review/useReviewDue";
import { useStartNewThread } from "../features/thread/useThreadList";
import { t } from "../i18n/t";
import { APP_ROUTES } from "./routes";
import { ThreadMenu } from "./ThreadMenu";
import { MAP_TOGGLE_ID } from "./useMapPanel";

export interface TopBarProps {
  readonly title: string;
  readonly mapOpen: boolean;
  readonly onToggleMap: () => void;
}

/**
 * The app bar: brand (back to the empty first view, for a new thread), the conversation title (which opens the thread list and the other pages), a quiet review
 * count when something is due, the comprehension map toggle and the account menu.
 */
export function TopBar({ title, mapOpen, onToggleMap }: TopBarProps): ReactNode {
  const due = useReviewDue();
  const startNew = useStartNewThread();
  return (
    <header className="top" data-tauri-drag-region>
      <button type="button" className="top__brand" aria-label={t("page.home")} onClick={startNew}>
        <BrandMark />
        <span aria-hidden="true">{t("top.brand")}</span>
      </button>
      <ThreadMenu title={title} reviewDue={due} />
      {due !== null && due > 0 ? (
        <a
          className="top__review"
          href={APP_ROUTES.review}
          aria-label={t("nav.reviewDue", { n: due })}
        >
          <span className="top__review-label" aria-hidden="true">
            {t("nav.review")}
          </span>
          <span className="top__due" aria-hidden="true">
            {due}
          </span>
        </a>
      ) : null}
      <button
        id={MAP_TOGGLE_ID}
        type="button"
        className="top__map"
        aria-expanded={mapOpen}
        aria-controls="map-rail"
        onClick={onToggleMap}
      >
        <MapIcon />
        <span>{t("top.map")}</span>
      </button>
      <AccountMenu />
    </header>
  );
}
