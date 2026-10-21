import type { ReactNode } from "react";
import { useState } from "react";

import { Button, TextField } from "../../design-system";
import { t } from "../../i18n/t";
import { AuthFrame } from "./AuthFrame";
import { AuthAlert } from "./authParts";
import { authErrorMessage, isEmailNotVerified } from "./authMessages";
import { PasswordField } from "./PasswordField";
import { ResendVerification } from "./ResendVerification";
import { AUTH_ROUTES, queryParam, safeNext } from "./routes";
import { useAuth } from "./useAuth";
import { useAuthSubmit } from "./useAuthSubmit";

export interface LoginPageProps {
  /**
   * True when AuthGate renders the page. A successful sign-in then re-renders the gate's children in place.
   * The route version leaves the page for the `next` target instead.
   */
  readonly inline?: boolean;
}

interface LoginFailureProps {
  readonly failure: unknown;
  readonly email: string;
}

/** The failed sign-in, worded by its problem code. An unverified address also gets a way to a fresh link. */
function LoginFailure({ failure, email }: LoginFailureProps): ReactNode {
  if (failure === null) {
    return null;
  }
  return (
    <AuthAlert message={authErrorMessage(failure, "auth.error.invalidCredentials")}>
      {isEmailNotVerified(failure) ? <ResendVerification email={email} /> : null}
    </AuthAlert>
  );
}

function LoginFooter(): ReactNode {
  return (
    <p>
      {t("auth.login.noAccount")} <a href={AUTH_ROUTES.signup}>{t("auth.login.signup")}</a>
    </p>
  );
}

export function LoginPage({ inline = false }: LoginPageProps): ReactNode {
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { busy, failure, onSubmit } = useAuthSubmit(async () => {
    await signIn({ email, password });
    if (!inline) {
      window.location.assign(safeNext(queryParam("next")));
    }
  });

  return (
    <AuthFrame title={t("auth.login.title")} lead={t("auth.login.lead")} footer={<LoginFooter />}>
      <form className="auth-form" onSubmit={onSubmit}>
        <TextField
          label={t("auth.login.email")}
          hideLabel={false}
          type="email"
          name="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
          }}
        />
        <PasswordField
          label={t("auth.login.password")}
          name="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
          }}
        />
        <a className="auth-form__aside" href={AUTH_ROUTES.forgot}>
          {t("auth.login.forgot")}
        </a>
        <Button variant="primary" type="submit" disabled={busy} className="auth-submit">
          {busy ? t("auth.busy") : t("auth.login.submit")}
        </Button>
      </form>
      <LoginFailure failure={failure} email={email} />
    </AuthFrame>
  );
}
