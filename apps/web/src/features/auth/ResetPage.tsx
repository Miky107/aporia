import type { ReactNode } from "react";
import { useEffect, useState } from "react";

import { Button } from "../../design-system";
import { t } from "../../i18n/t";
import { AuthFrame } from "./AuthFrame";
import { AuthAlert, AuthLinkButton, AuthNotice } from "./authParts";
import { resetPassword } from "./authApi";
import { authErrorCode, authErrorMessage } from "./authMessages";
import { PasswordField } from "./PasswordField";
import { AUTH_ROUTES, clearQueryParam, tokenFromUrl } from "./routes";
import { useAuthSubmit } from "./useAuthSubmit";

/** Matches the API's minimum (AuthPasswordResetRequest). */
const PASSWORD_MIN_LENGTH = 12;

function RequestNewLink(): ReactNode {
  return <a href={AUTH_ROUTES.forgot}>{t("auth.reset.requestNew")}</a>;
}

/** Reads the one-time token from `?token=`, then removes it from the address bar so it stays out of history. */
export function ResetPage(): ReactNode {
  const [token] = useState(() => tokenFromUrl());
  useEffect(() => {
    clearQueryParam("token");
  }, []);

  if (token === null) {
    return (
      <AuthFrame title={t("auth.reset.missingTitle")} footer={<RequestNewLink />}>
        <AuthAlert message={t("auth.reset.missing")} />
      </AuthFrame>
    );
  }
  return <ResetForm token={token} />;
}

interface ResetFormProps {
  readonly token: string;
}

function ResetForm({ token }: ResetFormProps): ReactNode {
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const { busy, failure, onSubmit } = useAuthSubmit(async () => {
    await resetPassword({ token, password });
    setDone(true);
  });

  if (done) {
    return (
      <AuthFrame title={t("auth.reset.doneTitle")}>
        <AuthNotice message={t("auth.reset.done")} />
        <AuthLinkButton href={AUTH_ROUTES.login}>{t("auth.signIn")}</AuthLinkButton>
      </AuthFrame>
    );
  }

  const linkSpent = authErrorCode(failure) === "invalid-token";
  return (
    <AuthFrame title={t("auth.reset.title")} lead={t("auth.reset.lead")}>
      <form className="auth-form" onSubmit={onSubmit}>
        <PasswordField
          label={t("auth.reset.password")}
          hint={t("auth.reset.passwordHint")}
          name="password"
          autoComplete="new-password"
          minLength={PASSWORD_MIN_LENGTH}
          required
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
          }}
        />
        {failure === null ? null : (
          <AuthAlert message={authErrorMessage(failure)}>
            {linkSpent ? <RequestNewLink /> : null}
          </AuthAlert>
        )}
        <Button variant="primary" type="submit" disabled={busy} className="auth-submit">
          {busy ? t("auth.busy") : t("auth.reset.submit")}
        </Button>
      </form>
    </AuthFrame>
  );
}
