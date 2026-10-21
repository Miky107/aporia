import { useCallback, useEffect, useState } from "react";

import { decideLink, listLinks } from "./api";
import type { ConceptLink } from "./api";

export type LinkDecision = "confirm" | "reject";

export type LinksState =
  | { readonly kind: "loading" }
  | { readonly kind: "error" }
  | { readonly kind: "ready"; readonly items: readonly ConceptLink[] };

/** What the last decision did, announced politely: kept, dismissed, or rolled back after a failure. */
export type LinkNotice = "confirmed" | "rejected" | "failed" | null;

export interface ConceptLinksControl {
  readonly state: LinksState;
  readonly notice: LinkNotice;
  readonly decide: (link: ConceptLink, decision: LinkDecision) => void;
  readonly reload: () => void;
}

/** Puts a link back where it was, unless it is already there. */
export function restoreLink(
  items: readonly ConceptLink[],
  link: ConceptLink,
  index: number,
): ConceptLink[] {
  if (items.some((item) => item.id === link.id)) {
    return [...items];
  }
  const next = [...items];
  next.splice(Math.min(index, next.length), 0, link);
  return next;
}

/**
 * Suggested links for the signed-in learner, only those suggested in `threadId` when it is given. A decision removes
 * the link at once and restores it if saving fails.
 */
export function useConceptLinks(threadId?: string): ConceptLinksControl {
  const [state, setState] = useState<LinksState>({ kind: "loading" });
  const [notice, setNotice] = useState<LinkNotice>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let live = true;
    listLinks(threadId === undefined ? "suggested" : { status: "suggested", threadId }).then(
      (page) => {
        if (live) setState({ kind: "ready", items: page.items });
      },
      () => {
        if (live) setState({ kind: "error" });
      },
    );
    return () => {
      live = false;
    };
  }, [threadId, round]);

  const decide = useCallback((link: ConceptLink, decision: LinkDecision) => {
    let index = 0;
    setState((prev) => {
      if (prev.kind !== "ready") return prev;
      index = prev.items.findIndex((item) => item.id === link.id);
      return { kind: "ready", items: prev.items.filter((item) => item.id !== link.id) };
    });
    setNotice(decision === "confirm" ? "confirmed" : "rejected");
    decideLink(link.id, decision).catch(() => {
      setState((prev) =>
        prev.kind === "ready"
          ? { kind: "ready", items: restoreLink(prev.items, link, index) }
          : prev,
      );
      setNotice("failed");
    });
  }, []);

  const reload = useCallback(() => {
    setState({ kind: "loading" });
    setRound((value) => value + 1);
  }, []);

  return { state, notice, decide, reload };
}
