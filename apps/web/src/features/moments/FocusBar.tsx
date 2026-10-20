import type { ReactNode } from "react";

import { Button } from "../../design-system";
import { t } from "../../i18n/t";

export interface FocusBarProps {
  readonly figNumber: number;
  readonly onReturn: () => void;
}

/** Shown while the learner is looking at an earlier figure. */
export function FocusBar({ figNumber, onReturn }: FocusBarProps): ReactNode {
  return (
    <div className="focus-bar" role="status">
      <p className="focus-bar__label">{t("focus.current", { n: figNumber })}</p>
      <p className="focus-bar__hint">{t("focus.hint")}</p>
      <Button variant="ghost" onClick={onReturn}>
        {t("focus.return")}
      </Button>
    </div>
  );
}
