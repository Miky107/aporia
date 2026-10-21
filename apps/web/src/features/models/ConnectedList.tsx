import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import { VisuallyHidden } from "../../design-system";
import { t } from "../../i18n/t";
import type { ProviderId } from "./api";
import { ConnectionCard } from "./ConnectionCard";
import { providerLabel } from "./providers";
import { useFallbackOrder } from "./useFallbackOrder";
import type { FallbackOrder } from "./useFallbackOrder";
import type { ModelsControls } from "./useModels";

type Direction = "up" | "down";

const buttonId = (provider: ProviderId, direction: Direction): string =>
  `models-order-${provider}-${direction}`;

interface OrderControlsProps {
  readonly provider: ProviderId;
  readonly position: number;
  readonly total: number;
  readonly disabled: boolean;
  readonly onMove: (provider: ProviderId, direction: Direction) => void;
}

/** Up and down as plain buttons: reachable with Tab, pressed with Enter or Space, named for the provider. */
function OrderControls({
  provider,
  position,
  total,
  disabled,
  onMove,
}: OrderControlsProps): ReactNode {
  const name = providerLabel(provider);
  return (
    <div className="models-order">
      <span className="models-order__position">
        {t("models.order.position", { n: position, total })}
      </span>
      <button
        id={buttonId(provider, "up")}
        type="button"
        className="models-order__move"
        aria-label={t("models.order.upLabel", { provider: name })}
        disabled={disabled || position === 1}
        onClick={() => {
          onMove(provider, "up");
        }}
      >
        {t("models.order.up")}
      </button>
      <button
        id={buttonId(provider, "down")}
        type="button"
        className="models-order__move"
        aria-label={t("models.order.downLabel", { provider: name })}
        disabled={disabled || position === total}
        onClick={() => {
          onMove(provider, "down");
        }}
      >
        {t("models.order.down")}
      </button>
    </div>
  );
}

/** Keeps focus on the moved provider's button; at an edge, where that button is disabled, on its other one. */
function useFocusAfterMove(order: FallbackOrder) {
  const [target, setTarget] = useState<{ provider: ProviderId; direction: Direction } | null>(null);
  useEffect(() => {
    if (target === null) return;
    const other: Direction = target.direction === "up" ? "down" : "up";
    const first = document.getElementById(buttonId(target.provider, target.direction));
    const fallback = document.getElementById(buttonId(target.provider, other));
    const usable = first instanceof HTMLButtonElement && !first.disabled ? first : fallback;
    usable?.focus();
  }, [target, order.items]);
  return (provider: ProviderId, direction: Direction): void => {
    setTarget({ provider, direction });
    order.move(provider, direction === "up" ? -1 : 1);
  };
}

function OrderNote({ order }: { readonly order: FallbackOrder }): ReactNode {
  if (order.state === "unsupported" || order.state === "failed") {
    return (
      <p className="privacy-notice" role={order.state === "failed" ? "alert" : undefined}>
        {order.state === "failed" ? t("models.order.failed") : t("models.order.unsupported")}
      </p>
    );
  }
  return (
    <VisuallyHidden live="polite">
      {order.moved === null
        ? ""
        : t("models.order.moved", {
            provider: providerLabel(order.moved.provider),
            n: order.moved.position,
          })}
    </VisuallyHidden>
  );
}

/** "Connected": every stored connection in fallback order, with test, delete and the controls that reorder them. */
export function ConnectedList({ controls }: { readonly controls: ModelsControls }): ReactNode {
  const items = controls.view.kind === "ready" ? controls.view.items : [];
  const order = useFallbackOrder(items);
  const onMove = useFocusAfterMove(order);
  const reorderable = order.items.length > 1 && order.state !== "unsupported";
  return (
    <div className="models-connected" aria-labelledby="models-connected-title">
      <h3 className="models-add__title" id="models-connected-title">
        {t("models.connected.title")}
      </h3>
      {order.items.length === 0 ? <p className="privacy-status">{t("models.empty")}</p> : null}
      {reorderable ? <p className="privacy-meta">{t("models.order.lead")}</p> : null}
      <ul className="models-list">
        {order.items.map((item, index) => (
          <ConnectionCard
            key={item.provider}
            item={item}
            controls={controls}
            order={
              reorderable ? (
                <OrderControls
                  provider={item.provider}
                  position={index + 1}
                  total={order.items.length}
                  disabled={order.state === "saving"}
                  onMove={onMove}
                />
              ) : null
            }
          />
        ))}
      </ul>
      <OrderNote order={order} />
    </div>
  );
}
