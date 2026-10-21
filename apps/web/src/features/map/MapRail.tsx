import type { KeyboardEvent, ReactNode } from "react";

import { nextIndex } from "../../design-system/listKeys";
import { t } from "../../i18n/t";
import type { MapNode } from "../thread/threadMap";
import { MapLegend } from "./MapLegend";
import { MapPath } from "./MapPath";
import type { MapPathProps } from "./MapPath";
import { MapNodeItem } from "./MapNodeItem";
import "./map.css";

export interface MapRailProps {
  readonly nodes: readonly MapNode[];
  readonly open: boolean;
  readonly onHide: () => void;
  /** The thread's learning path with coverage; left out when there is no thread yet. */
  readonly path?: MapPathProps | undefined;
}

/** The comprehension map: an aside beside the thread, or a bottom sheet on narrow screens. */
export function MapRail({ nodes, open, onHide, path }: MapRailProps): ReactNode {
  return (
    <aside id="map-rail" className="rail" aria-label={t("map.heading")} data-open={open}>
      <span className="grab" aria-hidden="true" />
      <header className="rh">
        <div>
          <h2>{t("map.heading")}</h2>
          <p>{t("map.subtitle")}</p>
        </div>
        <button type="button" className="hide" onClick={onHide} aria-label={t("map.hide")}>
          ×
        </button>
      </header>
      {nodes.length === 0 ? (
        <p className="map-empty">{t("map.empty")}</p>
      ) : (
        <ol className="path" aria-label={t("map.list")} onKeyDown={moveListFocus}>
          {nodes.map((node) => (
            <MapNodeItem key={node.momentId} node={node} />
          ))}
        </ol>
      )}
      {path === undefined ? null : <MapPath items={path.items} href={path.href} />}
      <MapLegend />
    </aside>
  );
}

/** Arrow, Home and End move through the visible buttons of the list. */
function moveListFocus(event: KeyboardEvent<HTMLOListElement>): void {
  const buttons = visibleButtons(event.currentTarget);
  const current = buttons.findIndex((button) => button === event.target);
  const next = nextIndex(current, buttons.length, event.key);
  const target = next === null ? undefined : buttons[next];
  if (target !== undefined) {
    event.preventDefault();
    target.focus();
  }
}

function visibleButtons(list: HTMLElement): HTMLButtonElement[] {
  return Array.from(list.querySelectorAll<HTMLButtonElement>("button")).filter(
    (button) => button.closest("[hidden]") === null,
  );
}
