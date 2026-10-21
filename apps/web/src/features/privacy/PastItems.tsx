import { useId } from "react";
import type { ReactNode } from "react";

import { Button } from "../../design-system";
import { t } from "../../i18n/t";
import { isBusy } from "./usePastItems";
import type { PastItemsControls } from "./usePastItems";

interface PastItemsProps<T> {
  readonly title: string;
  readonly controls: PastItemsControls<T>;
  readonly keyOf: (item: T) => string;
  readonly describe: (item: T) => string;
}

/** A quiet record of earlier requests under a section. Nothing shows until there is something to list. */
export function PastItems<T>({ title, controls, keyOf, describe }: PastItemsProps<T>): ReactNode {
  const titleId = useId();
  const { items, status } = controls;
  if (items.length === 0) {
    return status === "error" ? (
      <p className="privacy-meta">{t("privacy.history.loadFailed")}</p>
    ) : null;
  }
  return (
    <div className="privacy-history">
      <h3 className="privacy-history__title" id={titleId}>
        {title}
      </h3>
      <ul className="privacy-history__list" aria-labelledby={titleId}>
        {items.map((item) => (
          <li key={keyOf(item)}>{describe(item)}</li>
        ))}
      </ul>
      {controls.hasMore ? (
        <Button disabled={isBusy(status)} onClick={controls.more}>
          {t("privacy.history.more")}
        </Button>
      ) : null}
      {status === "error" ? (
        <p className="privacy-notice">{t("privacy.history.loadFailed")}</p>
      ) : null}
    </div>
  );
}
