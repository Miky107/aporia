import { useCallback, useState } from "react";

import { isUnsupported, saveProviderOrder } from "./api";
import type { ProviderConnection, ProviderId } from "./api";

/** idle: nothing pending. unsupported: this API keeps its default order, so the controls step aside. */
export type OrderState = "idle" | "saving" | "unsupported" | "failed";

export interface FallbackOrder {
  /** The connections in the order Aporia tries them. */
  readonly items: readonly ProviderConnection[];
  readonly state: OrderState;
  /** The last move that was saved, for the live announcement. */
  readonly moved: { readonly provider: ProviderId; readonly position: number } | null;
  readonly move: (provider: ProviderId, delta: -1 | 1) => void;
}

/** The connections sorted by a kept order; connections the order does not name keep the server's order, last. */
export function applyOrder(
  items: readonly ProviderConnection[],
  order: readonly ProviderId[] | null,
): readonly ProviderConnection[] {
  if (order === null) return items;
  const rank = (item: ProviderConnection): number => {
    const index = order.indexOf(item.provider);
    return index === -1 ? order.length + items.indexOf(item) : index;
  };
  return [...items].sort((a, b) => rank(a) - rank(b));
}

/** The ids with one moved by delta, or the same array when it is already at that edge. */
export function moveProvider(
  ids: readonly ProviderId[],
  provider: ProviderId,
  delta: -1 | 1,
): readonly ProviderId[] {
  const from = ids.indexOf(provider);
  const to = from + delta;
  if (from === -1 || to < 0 || to >= ids.length) return ids;
  const next = [...ids];
  next.splice(from, 1);
  next.splice(to, 0, provider);
  return next;
}

type SaveOrder = (providers: readonly ProviderId[]) => Promise<void>;

/**
 * The learner's fallback order. The list starts in the order the server returns it. Each move shows at once and is
 * saved; when saving fails the list goes back, and when the API has no order route the controls are retired.
 */
export function useFallbackOrder(
  items: readonly ProviderConnection[],
  save: SaveOrder = saveProviderOrder,
): FallbackOrder {
  const [order, setOrder] = useState<readonly ProviderId[] | null>(null);
  const [state, setState] = useState<OrderState>("idle");
  const [moved, setMoved] = useState<FallbackOrder["moved"]>(null);
  const ordered = applyOrder(items, order);
  const move = useCallback(
    (provider: ProviderId, delta: -1 | 1) => {
      const ids = ordered.map((item) => item.provider);
      const next = moveProvider(ids, provider, delta);
      if (next === ids) return;
      setOrder(next);
      setState("saving");
      setMoved(null);
      save(next).then(
        () => {
          setState("idle");
          setMoved({ provider, position: next.indexOf(provider) + 1 });
        },
        (error: unknown) => {
          setOrder(order);
          setState(isUnsupported(error) ? "unsupported" : "failed");
        },
      );
    },
    [ordered, order, save],
  );
  return { items: ordered, state, moved, move };
}
