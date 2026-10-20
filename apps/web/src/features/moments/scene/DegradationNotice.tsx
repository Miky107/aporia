import type { ReactNode } from "react";

import { t } from "../../../i18n/t";
import type { MessageKey } from "../../../i18n/en";
import type { Degradation } from "./runtime-adapter";

const NOTICE_KEYS: Readonly<Record<Degradation["rung"], MessageKey | null>> = {
  none: null,
  primitive: "scene.degraded.primitive",
  table: "scene.degraded.table",
  text: "scene.degraded.text",
};

/** ADR-028: the panel is never blank; when the figure is not drawn as authored it says so. */
export function DegradationNotice({ degradation }: { readonly degradation: Degradation }): ReactNode {
  const key = NOTICE_KEYS[degradation.rung];
  return key === null ? null : (
    <p className="scene-view__notice" role="status" data-rung={degradation.rung}>
      {t(key)}
    </p>
  );
}
