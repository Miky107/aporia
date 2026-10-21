import type { ReactNode } from "react";

import { t } from "../../i18n/t";

/** Shown while the tutor has not yet produced text for the learner's turn. */
export function ThinkingIndicator(): ReactNode {
  return (
    <p className="thinking">
      <span className="thinking__dot" aria-hidden="true" />
      {t("thinking.label")}
    </p>
  );
}
