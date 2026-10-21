import type { ReactNode } from "react";

import { APP_ROUTES } from "../../app/routes";
import { t } from "../../i18n/t";
import type { MessageKey } from "../../i18n/en";
import { AUTH_ROUTES } from "../auth/routes";
import { isDesktopRuntime } from "../session/api/apiRuntime";

/** Sign-in brings the person back to these settings. */
export const SIGN_IN_HREF = `${AUTH_ROUTES.login}?next=${encodeURIComponent(APP_ROUTES.settings)}`;

/** Shown where an action needs a session that is gone, for example after an account erasure was requested. */
export function SignedOutNote({
  message = "privacy.signedOut",
}: {
  readonly message?: MessageKey;
}): ReactNode {
  if (isDesktopRuntime()) {
    // No sign-in exists on the desktop: a refused request means the loopback session is stale.
    return <p className="privacy-status">{t("desktop.unauthorized")}</p>;
  }
  return (
    <p className="privacy-status">
      {t(message)}{" "}
      <a className="privacy-link" href={SIGN_IN_HREF}>
        {t("privacy.signIn")}
      </a>
    </p>
  );
}
