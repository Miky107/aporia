import { useId } from "react";
import type { ReactNode } from "react";

import { VisuallyHidden } from "../../design-system";
import { t } from "../../i18n/t";
import type { Support } from "../curriculum/pathModel";
import type { MapState } from "../thread/threadMap";
import { STATE_LABEL, SUPPORT_LABEL } from "./mapLabels";

/** One idea of the thread's learning path as the map shows it: a title and, once touched, its state. */
export interface MapPathItem {
  readonly key: string;
  readonly title: string;
  readonly state: MapState | null;
  /** Understood with help, or solved on one's own; absent or null when neither applies. */
  readonly support?: Support | null | undefined;
}

export interface MapPathProps {
  /** Ideas in learning order; null when the thread has no compiled path yet. */
  readonly items: readonly MapPathItem[] | null;
  readonly href: string;
}

function MapPathRow({ item }: { readonly item: MapPathItem }): ReactNode {
  const support = item.support ?? null;
  return (
    <li className="mpath__item" data-state={item.state ?? "none"}>
      <span className="st" data-state={item.state ?? "none"} aria-hidden="true" />
      <span className="mpath__t">{item.title}</span>
      {support === null ? null : (
        <span className="mpath__support">{t(SUPPORT_LABEL[support])}</span>
      )}
      <VisuallyHidden>
        {item.state === null ? t("curriculum.path.notStarted") : t(STATE_LABEL[item.state])}
      </VisuallyHidden>
    </li>
  );
}

/** The learning path folded into the map: ideas in order with the same markers as the figures, and a way to the page. */
export function MapPath({ items, href }: MapPathProps): ReactNode {
  const headingId = useId();
  const empty = items === null || items.length === 0;
  return (
    <section className="mpath" aria-labelledby={headingId}>
      <h3 id={headingId} className="mpath__h">
        {t("curriculum.map.heading")}
      </h3>
      {empty ? (
        <p className="map-empty">{t("curriculum.map.none")}</p>
      ) : (
        <ol className="mpath__list" aria-label={t("curriculum.map.list")}>
          {items.map((item) => (
            <MapPathRow key={item.key} item={item} />
          ))}
        </ol>
      )}
      <a className="mpath__open" href={href}>
        {t(empty ? "curriculum.map.build" : "curriculum.map.open")}
        <span aria-hidden="true"> ›</span>
      </a>
    </section>
  );
}
