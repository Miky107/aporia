import type { ReactNode } from "react";
import { useState } from "react";

import { Button, TextField } from "../../design-system";
import { t } from "../../i18n/t";
import { AuthAlert, AuthNotice } from "./authParts";
import { resendVerification } from "./authApi";
import { authErrorMessage } from "./authMessages";
import { useAuthSubmit } from "./useAuthSubmit";

export interface ResendVerificationProps {
  /** The address to resend to when the page already knows it. Without one, the learner types it here. */
  readonly email?: string;
}

/**
 * Asks the API for a fresh verification link. The API answers the same for every address, so the confirmation
 * never says whether the account exists.
 */
export function ResendVerification({ email }: ResendVerificationProps): ReactNode {
  const [typed, setTyped] = useState("");
  const [sent, setSent] = useState(false);
  const target = email ?? typed;
  const { busy, failure, onSubmit } = useAuthSubmit(async () => {
    await resendVerification({ email: target });
    setSent(true);
  });

  if (sent) {
    return <AuthNotice message={t("auth.resend.done")} />;
  }
  return (
    <form className="auth-form auth-form--inline" onSubmit={onSubmit}>
      {email === undefined ? (
        <TextField
          label={t("auth.resend.email")}
          hideLabel={false}
          type="email"
          name="email"
          autoComplete="email"
          required
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
          }}
        />
      ) : null}
      {failure === null ? null : <AuthAlert message={authErrorMessage(failure)} />}
      <Button variant="ghost" type="submit" disabled={busy} className="auth-secondary">
        {busy ? t("auth.busy") : t("auth.resend.action")}
      </Button>
    </form>
  );
}
