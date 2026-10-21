import { useCallback, useEffect, useRef, useState } from "react";

import type { KeysetPage } from "./api";

/** One keyset page as the privacy list routes return it, newest first. */
export interface PastPage<T> {
  readonly items: readonly T[];
  readonly nextCursor: string | null;
}

export type PastPageLoader<T> = (page: KeysetPage) => Promise<PastPage<T>>;

export type PastStatus = "loading" | "ready" | "more" | "error";

export interface PastItemsControls<T> {
  readonly items: readonly T[];
  readonly status: PastStatus;
  readonly hasMore: boolean;
  readonly more: () => void;
}

interface PastState<T> {
  readonly items: readonly T[];
  readonly nextCursor: string | null;
  readonly status: PastStatus;
}

/** A page is on its way; another request would only race it. */
export function isBusy(status: PastStatus): boolean {
  return status === "loading" || status === "more";
}

/** A short first page: the list is a record of past requests, not the main action of the section. */
export const PAST_PAGE_SIZE = 5;

/**
 * Past requests, one keyset page at a time. The first page is read again whenever `refreshKey` changes, so the list
 * follows the request in progress; earlier pages are appended on demand. While a page loads, the rows already shown
 * stay in place.
 */
export function usePastItems<T>(load: PastPageLoader<T>, refreshKey: string): PastItemsControls<T> {
  const [state, setState] = useState<PastState<T>>({
    items: [],
    nextCursor: null,
    status: "loading",
  });
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    let live = true;
    setState((current) => ({ ...current, status: "loading" }));
    load({ limit: PAST_PAGE_SIZE }).then(
      (page) => {
        if (live) setState({ items: page.items, nextCursor: page.nextCursor, status: "ready" });
      },
      () => {
        if (live) setState((current) => ({ ...current, status: "error" }));
      },
    );
    return () => {
      live = false;
    };
  }, [load, refreshKey]);

  const more = useCallback(() => {
    const cursor = stateRef.current.nextCursor;
    if (cursor === null || isBusy(stateRef.current.status)) {
      return;
    }
    setState((current) => ({ ...current, status: "more" }));
    load({ limit: PAST_PAGE_SIZE, cursor }).then(
      (page) => {
        setState((current) => ({
          items: [...current.items, ...page.items],
          nextCursor: page.nextCursor,
          status: "ready",
        }));
      },
      () => {
        setState((current) => ({ ...current, status: "error" }));
      },
    );
  }, [load]);

  return { items: state.items, status: state.status, hasMore: state.nextCursor !== null, more };
}
