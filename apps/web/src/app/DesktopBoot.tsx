import type { ReactNode } from "react";

import { BrandMark } from "../design-system/icons";
import "../features/auth/auth.css";
import { t } from "../i18n/t";

export interface DesktopBootProps {
  /** starting: the shell is still bringing up the local API; failed: it could not. */
  readonly state: "starting" | "failed";
}

/** What the desktop window shows before the local API answers, or when it never does. */
export function DesktopBoot({ state }: DesktopBootProps): ReactNode {
  return (
    <div className="auth-checking" data-tauri-drag-region>
      <BrandMark />
      {state === "starting" ? (
        <p role="status">{t("desktop.starting")}</p>
      ) : (
        <p role="alert">{t("desktop.failed")}</p>
      )}
    </div>
  );
}
