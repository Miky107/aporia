import type { ReactNode } from "react";
import { useState } from "react";

import { Button, TextField } from "../../design-system";
import { t } from "../../i18n/t";
import { AuthFrame } from "./AuthFrame";
import { AuthAlert, AuthNotice } from "./authParts";
import { requestPasswordReset } from "./authApi";
import { authErrorMessage } from "./authMessages";
import { AUTH_ROUTES } from "./routes";
import { useAuthSubmit } from "./useAuthSubmit";

function BackToSignIn(): ReactNode {
  return <a href={AUTH_ROUTES.login}>{t("auth.backToSignIn")}</a>;
}

export function ForgotPage(): ReactNode {
  const [email, setEmail] = useState("");
  const [done, setDone] = useState(false);
  const { busy, failure, onSubmit } = useAuthSubmit(async () => {
    await requestPasswordReset({ email });
    setDone(true);
  });

  if (done) {
    return (
      <AuthFrame title={t("auth.forgot.doneTitle")} footer={<BackToSignIn />}>
        <AuthNotice message={t("auth.forgot.done")} />
      </AuthFrame>
    );
  }

  return (
    <AuthFrame
      title={t("auth.forgot.title")}
      lead={t("auth.forgot.lead")}
      footer={<BackToSignIn />}
    >
      <form className="auth-form" onSubmit={onSubmit}>
        <TextField
          label={t("auth.forgot.email")}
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
        {failure === null ? null : <AuthAlert message={authErrorMessage(failure)} />}
        <Button variant="primary" type="submit" disabled={busy} className="auth-submit">
          {busy ? t("auth.busy") : t("auth.forgot.submit")}
        </Button>
      </form>
    </AuthFrame>
  );
}
