import type { ReactNode } from "react";

import { t } from "../../i18n/t";
import type { PanelMoment } from "./momentModel";

export interface MomentStripProps {
  readonly moments: readonly PanelMoment[];
  readonly displayedId: string | null;
  readonly onSelect: (id: string) => void;
}

/** One button per figure, in arrival order. The displayed figure is marked with aria-current. */
export function MomentStrip({ moments, displayedId, onSelect }: MomentStripProps): ReactNode {
  if (moments.length === 0) {
    return null;
  }
  return (
    <nav aria-label={t("panel.strip.label")} className="moment-strip">
      <ol>
        {moments.map((moment) => (
          <li key={moment.id}>
            <button
              type="button"
              className="moment-strip__item"
              aria-current={moment.id === displayedId ? "true" : undefined}
              onClick={() => {
                onSelect(moment.id);
              }}
            >
              {t("panel.strip.item", { n: moment.figNumber, title: moment.title })}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
