import type { ReactNode } from "react";

import { t } from "../../i18n/t";

export interface MomentCardProps {
  readonly figNumber: number;
  readonly title: string;
  readonly onOpen: () => void;
}

/** Inline figure reference in the chat. Opening it focuses that moment in the panel. */
export function MomentCard({ figNumber, title, onOpen }: MomentCardProps): ReactNode {
  return (
    <li className="message message--moment">
      <button
        type="button"
        className="moment-card"
        aria-label={t("moment.openLabel", { n: figNumber, title })}
        onClick={onOpen}
      >
        {t("moment.reference", { n: figNumber, title })}
      </button>
    </li>
  );
}
