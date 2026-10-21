import { useState } from "react";
import type { ReactNode } from "react";

import { Button } from "../../design-system";
import { t } from "../../i18n/t";
import { formatDate } from "../../lib/format";
import type { AuthUser } from "../auth/authApi";
import { requestPasswordReset } from "../auth/authApi";
import { authErrorMessage } from "../auth/authMessages";
import { AUTH_ROUTES } from "../auth/routes";
import { useAuth } from "../auth/useAuth";
import { ThemeToggle } from "../theme/ThemeToggle";
import { accountInitial, accountName } from "./identity";

interface UserProps {
  readonly user: AuthUser;
}

/** Who is signed in. Read-only: the API has no profile edit yet. */
export function ProfileSection({ user }: UserProps): ReactNode {
  return (
    <section className="page-section account-page__section" aria-labelledby="account-profile">
      <h2 id="account-profile">{t("account.profile.title")}</h2>
      <div className="account-page__who">
        <span className="account-avatar account-avatar--page" aria-hidden="true">
          {accountInitial(user)}
        </span>
        <dl className="account-page__facts">
          {user.displayName ? (
            <div>
              <dt>{t("account.profile.name")}</dt>
              <dd>{accountName(user)}</dd>
            </div>
          ) : null}
          <div>
            <dt>{t("account.profile.email")}</dt>
            <dd>
              {user.email}{" "}
              <span className="account-page__tag" data-verified={user.emailVerified}>
                {t(user.emailVerified ? "account.profile.verified" : "account.profile.unverified")}
              </span>
            </dd>
          </div>
          <div>
            <dt>{t("account.profile.since")}</dt>
            <dd>{formatDate(user.createdAt)}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}

type PasswordState =
  | { readonly kind: "idle" }
  | { readonly kind: "sending" }
  | { readonly kind: "sent" }
  | { readonly kind: "failed"; readonly message: string };

/** Changing the password goes through the emailed reset link, the one flow the API offers for it. */
export function PasswordSection({ user }: UserProps): ReactNode {
  const [state, setState] = useState<PasswordState>({ kind: "idle" });
  const send = async (): Promise<void> => {
    setState({ kind: "sending" });
    try {
      await requestPasswordReset({ email: user.email });
      setState({ kind: "sent" });
    } catch (error) {
      setState({ kind: "failed", message: authErrorMessage(error) });
    }
  };
  return (
    <section className="page-section account-page__section" aria-labelledby="account-password">
      <h2 id="account-password">{t("account.password.title")}</h2>
      <p className="page-section__lead">{t("account.password.lead", { email: user.email })}</p>
      {state.kind === "sent" ? (
        <p className="privacy-status" role="status">
          {t("account.password.sent", { email: user.email })}
        </p>
      ) : (
        <Button disabled={state.kind === "sending"} onClick={() => void send()}>
          {t("account.password.send")}
        </Button>
      )}
      {state.kind === "failed" ? (
        <p className="privacy-notice" role="alert">
          {state.message}
        </p>
      ) : null}
    </section>
  );
}

export function AppearanceSection(): ReactNode {
  return (
    <section className="page-section account-page__section" aria-labelledby="account-theme">
      <h2 id="account-theme">{t("account.theme.title")}</h2>
      <p className="page-section__lead">{t("account.theme.lead")}</p>
      <ThemeToggle />
    </section>
  );
}

export function DevicesSection(): ReactNode {
  return (
    <section className="page-section account-page__section" aria-labelledby="account-devices">
      <h2 id="account-devices">{t("privacy.account.title")}</h2>
      <p className="page-section__lead">{t("privacy.account.lead")}</p>
      <a className="privacy-link privacy-link--action" href={AUTH_ROUTES.sessions}>
        {t("privacy.account.manage")}
      </a>
    </section>
  );
}

export function SignOutSection(): ReactNode {
  const { signOut } = useAuth();
  return (
    <section className="page-section account-page__section" aria-labelledby="account-signout">
      <h2 id="account-signout">{t("account.signOut.title")}</h2>
      <p className="page-section__lead">{t("account.signOut.lead")}</p>
      <Button
        onClick={() => {
          void signOut().then(() => {
            window.location.assign("/");
          });
        }}
      >
        {t("top.signOut")}
      </Button>
    </section>
  );
}
