import { useId, useState } from "react";
import type { ReactNode } from "react";

import { t } from "../../i18n/t";
import type { MapNode } from "../thread/threadMap";
import { goToScene } from "./goToScene";
import { STATE_LABEL } from "./mapLabels";

export interface MapNodeItemProps {
  readonly node: MapNode;
}

/** One figure on the map: a button that goes to its card, and an expander with the learner's words. */
export function MapNodeItem({ node }: MapNodeItemProps): ReactNode {
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const goTo = (): void => {
    goToScene(node.momentId);
  };

  return (
    <li className="nd" data-state={node.state} data-current={node.current}>
      <span className="st" data-state={node.state} aria-hidden="true" />
      <button
        type="button"
        className="main"
        onClick={goTo}
        aria-current={node.current ? "step" : undefined}
      >
        <span className="nt">{node.title}</span>
        <span className="ns">
          <span className="nf">{t("scene.fig", { n: node.figNumber })}</span>
          <span className="nstate">{t(STATE_LABEL[node.state])}</span>
        </span>
      </button>
      <button
        type="button"
        className="xp"
        aria-expanded={expanded}
        aria-controls={panelId}
        aria-label={t("map.expand", { title: node.title })}
        onClick={() => {
          setExpanded((value) => !value);
        }}
      >
        ›
      </button>
      <div className="exp" id={panelId} hidden={!expanded}>
        <p>{node.quote === null ? t("map.notYet") : t("map.quote", { text: node.quote })}</p>
        <button type="button" className="link" onClick={goTo}>
          {t("map.goTo")}
        </button>
      </div>
    </li>
  );
}
