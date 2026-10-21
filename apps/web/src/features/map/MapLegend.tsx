import type { ReactNode } from "react";

import { t } from "../../i18n/t";
import { MAP_STATES, STATE_LABEL, SUPPORT_LABEL, SUPPORTS } from "./mapLabels";

/** What the markers mean, folded so the map stays calm until asked. */
export function MapLegend(): ReactNode {
  return (
    <details className="legend">
      <summary aria-label={t("map.legendToggle")}>?</summary>
      <ul className="lg" aria-label={t("map.legend")}>
        {MAP_STATES.map((state) => (
          <li key={state}>
            <span className="st" data-state={state} aria-hidden="true" />
            {t(STATE_LABEL[state])}
          </li>
        ))}
        {SUPPORTS.map((support) => (
          <li key={support} className="lg__support">
            {t(SUPPORT_LABEL[support])}
          </li>
        ))}
      </ul>
    </details>
  );
}
