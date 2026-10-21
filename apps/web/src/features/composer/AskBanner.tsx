import type { ReactNode } from "react";

import { AskIcon } from "../../design-system/icons";
import { t } from "../../i18n/t";

export interface AskBannerProps {
  readonly figNumber: number;
  readonly onCancel: () => void;
}

/** Says which figure the next message is about, with a way to drop that and ask generally. */
export function AskBanner({ figNumber, onCancel }: AskBannerProps): ReactNode {
  return (
    <div className="ask-banner">
      <AskIcon />
      <span className="ask-banner__text">{t("composer.banner", { n: figNumber })}</span>
      <button
        type="button"
        className="ask-banner__close"
        aria-label={t("composer.bannerCancel")}
        onClick={onCancel}
      >
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
}
