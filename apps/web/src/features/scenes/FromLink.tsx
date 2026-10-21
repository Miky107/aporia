import type { ReactNode } from "react";

import { BackIcon } from "../../design-system/icons";
import { t } from "../../i18n/t";
import { goToScene } from "../map/goToScene";
import type { Figure } from "../thread/threadTypes";

/** The earlier figure a card builds on, one click away, so a branch never loses its thread. */
export function FromLink({ figure }: { readonly figure: Figure }): ReactNode {
  return (
    <button
      type="button"
      className="from-link"
      onClick={() => {
        goToScene(figure.momentId);
      }}
    >
      <BackIcon />
      <span>{t("scene.from", { n: figure.figNumber, title: figure.title })}</span>
    </button>
  );
}
