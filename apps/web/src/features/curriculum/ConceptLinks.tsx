import { useEffect, useId, useRef } from "react";
import type { ReactNode, RefObject } from "react";

import { Button } from "../../design-system";
import type { MessageKey } from "../../i18n/en";
import { t } from "../../i18n/t";
import type { ConceptLink } from "./api";
import { linkTitles } from "./pathModel";
import type { PathConcept } from "./pathModel";
import type { ConceptLinksControl, LinkDecision, LinkNotice } from "./useConceptLinks";

export interface ConceptLinksProps {
  readonly links: ConceptLinksControl;
  /** Concepts of the path, used to name the two ends of a link when they are known. */
  readonly concepts: readonly PathConcept[];
}

const RELATION: Readonly<Record<ConceptLink["relation"], MessageKey>> = {
  same_concept: "curriculum.links.relation.same_concept",
  prerequisite: "curriculum.links.relation.prerequisite",
  analogy: "curriculum.links.relation.analogy",
  contrasts_with: "curriculum.links.relation.contrasts_with",
};

const NOTICE: Readonly<Record<Exclude<LinkNotice, null>, MessageKey>> = {
  confirmed: "curriculum.links.confirmed",
  rejected: "curriculum.links.rejected",
  failed: "curriculum.links.decideError",
};

/** Suggested connections between ideas, each with the relation in plain words and a choice: confirm or not related. */
export function ConceptLinks({ links, concepts }: ConceptLinksProps): ReactNode {
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const focusAfter = useFocusAfterDecision(heading);
  const decide = (link: ConceptLink, decision: LinkDecision, index: number): void => {
    focusAfter(index);
    links.decide(link, decision);
  };

  return (
    <section className="page-section lp-links" aria-labelledby={headingId}>
      <h2 id={headingId} ref={heading} tabIndex={-1}>
        {t("curriculum.links.heading")}
      </h2>
      <p className="page-section__lead">{t("curriculum.links.lead")}</p>
      <p className="lp-links__notice" role="status" aria-live="polite" data-tone={links.notice}>
        {links.notice === null ? "" : t(NOTICE[links.notice])}
      </p>
      <LinksBody links={links} concepts={concepts} onDecide={decide} />
    </section>
  );
}

interface LinksBodyProps extends ConceptLinksProps {
  readonly onDecide: (link: ConceptLink, decision: LinkDecision, index: number) => void;
}

function LinksBody({ links, concepts, onDecide }: LinksBodyProps): ReactNode {
  const { state } = links;
  if (state.kind === "loading") {
    return <p className="lp-quiet">{t("page.loading")}</p>;
  }
  if (state.kind === "error") {
    return (
      <p className="lp-quiet lp-quiet--error">
        {t("curriculum.links.loadError")}{" "}
        <button type="button" className="lp-textbutton" onClick={links.reload}>
          {t("page.retry")}
        </button>
      </p>
    );
  }
  if (state.items.length === 0) {
    return <p className="lp-quiet">{t("curriculum.links.empty")}</p>;
  }
  return (
    <ul className="lp-linklist" aria-label={t("curriculum.links.list")}>
      {state.items.map((link, index) => (
        <LinkItem
          key={link.id}
          link={link}
          concepts={concepts}
          onDecide={(decision) => {
            onDecide(link, decision, index);
          }}
        />
      ))}
    </ul>
  );
}

interface LinkItemProps {
  readonly link: ConceptLink;
  readonly concepts: readonly PathConcept[];
  readonly onDecide: (decision: LinkDecision) => void;
}

function LinkItem({ link, concepts, onDecide }: LinkItemProps): ReactNode {
  const titles = linkTitles(link, concepts);
  const relationId = useId();
  return (
    <li className="lp-link" aria-labelledby={relationId}>
      <p className="lp-link__relation" id={relationId}>
        {t(RELATION[link.relation])}
      </p>
      {titles === null ? null : (
        <p className="lp-link__pair">
          {t("curriculum.links.pair", { a: titles[0], b: titles[1] })}
        </p>
      )}
      {link.mapping === null || link.mapping === "" ? null : (
        <p className="lp-link__mapping">{link.mapping}</p>
      )}
      {titles === null ? <p className="lp-link__gap">{t("curriculum.links.unnamed")}</p> : null}
      <div className="lp-link__actions">
        <Button
          variant="primary"
          onClick={() => {
            onDecide("confirm");
          }}
        >
          {t("curriculum.links.confirm")}
        </Button>
        <Button
          onClick={() => {
            onDecide("reject");
          }}
        >
          {t("curriculum.links.reject")}
        </Button>
      </div>
    </li>
  );
}

/**
 * A decided link leaves the list and takes its focused button with it. Focus then goes to the link that took its
 * place, the one before it, or the section heading when the list is empty.
 */
function useFocusAfterDecision(
  heading: RefObject<HTMLHeadingElement | null>,
): (index: number) => void {
  const pending = useRef<number | null>(null);
  useEffect(() => {
    const index = pending.current;
    if (index === null) {
      return;
    }
    pending.current = null;
    const items = heading.current?.parentElement?.querySelectorAll<HTMLLIElement>(".lp-link") ?? [];
    const target = items[Math.min(index, items.length - 1)];
    (target?.querySelector("button") ?? heading.current)?.focus();
  });
  return (index) => {
    pending.current = index;
  };
}
