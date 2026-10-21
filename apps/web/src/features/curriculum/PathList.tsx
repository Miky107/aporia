import type { ReactNode } from "react";

import { t, UI_LOCALE } from "../../i18n/t";
import { STATE_LABEL, SUPPORT_LABEL } from "../map/mapLabels";
import type { PathConcept } from "./pathModel";
import "../map/map.css";

export interface PathListProps {
  readonly concepts: readonly PathConcept[];
}

const LIST = new Intl.ListFormat(UI_LOCALE, { style: "long", type: "conjunction" });

/** The compiled path in learning order: each idea with its state marker, summary and what it builds on. */
export function PathList({ concepts }: PathListProps): ReactNode {
  if (concepts.length === 0) {
    return <p className="lp-quiet">{t("curriculum.path.emptyPath")}</p>;
  }
  return (
    <ol className="lp-steps" aria-label={t("curriculum.path.list")}>
      {concepts.map((concept, index) => (
        <PathStep key={concept.key} concept={concept} n={index + 1} />
      ))}
    </ol>
  );
}

function PathStep({
  concept,
  n,
}: {
  readonly concept: PathConcept;
  readonly n: number;
}): ReactNode {
  const state = concept.state ?? "none";
  return (
    <li className="lp-step" data-state={state}>
      <span className="st" data-state={state} aria-hidden="true" />
      <h3 className="lp-step__title">{concept.title}</h3>
      <p className="lp-step__meta">
        <span>{t("curriculum.path.step", { n })}</span>
        <span className="lp-step__state">
          {concept.state === null ? t("curriculum.path.notStarted") : t(STATE_LABEL[concept.state])}
        </span>
        {concept.support === null ? null : (
          <span className="lp-step__support">{t(SUPPORT_LABEL[concept.support])}</span>
        )}
      </p>
      {concept.summary === "" ? null : <p className="lp-step__summary">{concept.summary}</p>}
      {concept.requires.length === 0 ? null : (
        <p className="lp-step__requires">
          {t("curriculum.path.requires", { titles: LIST.format(concept.requires) })}
        </p>
      )}
    </li>
  );
}
