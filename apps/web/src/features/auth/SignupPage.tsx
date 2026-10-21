import type { ReactNode } from "react";
import { useState } from "react";

import { Button, TextField } from "../../design-system";
import { t } from "../../i18n/t";
import { AuthFrame } from "./AuthFrame";
import { AuthAlert } from "./authParts";
import { signup } from "./authApi";
import type { AuthSignupRequest } from "./authApi";
import { authErrorMessage } from "./authMessages";
import { PasswordField } from "./PasswordField";
import { ResendVerification } from "./ResendVerification";
import { AUTH_ROUTES } from "./routes";
import { useAuthSubmit } from "./useAuthSubmit";

/** Matches the API's minimum (AuthSignupRequest). */
const PASSWORD_MIN_LENGTH = 12;

interface SignupValues {
  readonly displayName: string;
  readonly email: string;
  readonly password: string;
}

/** Leaves the display name out when it is blank, so the account gets none rather than an empty one. */
function signupInput({ displayName, email, password }: SignupValues): AuthSignupRequest {
  const name = displayName.trim();
  return name === "" ? { email, password } : { displayName: name, email, password };
}

function SignInFooter(): ReactNode {
  return (
    <p>
      {t("auth.signup.haveAccount")} <a href={AUTH_ROUTES.login}>{t("auth.signIn")}</a>
    </p>
  );
}

export function SignupPage(): ReactNode {
  const [sentTo, setSentTo] = useState<string | null>(null);
  if (sentTo === null) {
    return <SignupForm onDone={setSentTo} />;
  }
  return (
    <AuthFrame
      title={t("auth.signup.doneTitle")}
      footer={<a href={AUTH_ROUTES.login}>{t("auth.backToSignIn")}</a>}
    >
      <p role="status" className="auth-panel__text">
        {t("auth.signup.done", { email: sentTo })}
      </p>
      <p className="auth-panel__text auth-panel__text--quiet">{t("auth.signup.resendPrompt")}</p>
      <ResendVerification email={sentTo} />
    </AuthFrame>
  );
}

interface SignupFormProps {
  readonly onDone: (email: string) => void;
}

function SignupForm({ onDone }: SignupFormProps): ReactNode {
  const [values, setValues] = useState<SignupValues>({ displayName: "", email: "", password: "" });
  const { busy, failure, onSubmit } = useAuthSubmit(async () => {
    await signup(signupInput(values));
    onDone(values.email);
  });

  const setField = (field: keyof SignupValues, value: string): void => {
    setValues((current) => ({ ...current, [field]: value }));
  };

  return (
    <AuthFrame
      title={t("auth.signup.title")}
      lead={t("auth.signup.lead")}
      footer={<SignInFooter />}
    >
      <form className="auth-form" onSubmit={onSubmit}>
        <SignupFields values={values} onChange={setField} />
        {failure === null ? null : <AuthAlert message={authErrorMessage(failure)} />}
        <Button variant="primary" type="submit" disabled={busy} className="auth-submit">
          {busy ? t("auth.busy") : t("auth.signup.submit")}
        </Button>
      </form>
    </AuthFrame>
  );
}

interface SignupFieldsProps {
  readonly values: SignupValues;
  readonly onChange: (field: keyof SignupValues, value: string) => void;
}

function SignupFields({ values, onChange }: SignupFieldsProps): ReactNode {
  return (
    <>
      <TextField
        label={t("auth.signup.name")}
        hideLabel={false}
        name="name"
        autoComplete="name"
        maxLength={80}
        value={values.displayName}
        onChange={(event) => {
          onChange("displayName", event.target.value);
        }}
      />
      <TextField
        label={t("auth.signup.email")}
        hideLabel={false}
        type="email"
        name="email"
        autoComplete="email"
        required
        value={values.email}
        onChange={(event) => {
          onChange("email", event.target.value);
        }}
      />
      <PasswordField
        label={t("auth.signup.password")}
        hint={t("auth.signup.passwordHint")}
        name="password"
        autoComplete="new-password"
        minLength={PASSWORD_MIN_LENGTH}
        required
        value={values.password}
        onChange={(event) => {
          onChange("password", event.target.value);
        }}
      />
    </>
  );
}
