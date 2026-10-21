import type { ReactNode } from "react";
import { useState } from "react";

import { TextField } from "../../design-system";
import type { TextFieldProps } from "../../design-system";
import { t } from "../../i18n/t";

export type PasswordFieldProps = Omit<TextFieldProps, "type" | "trailing" | "hideLabel">;

function EyeIcon({ open }: { readonly open: boolean }): ReactNode {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.75" />
      {open ? null : <path d="M4 20 20 4" />}
    </svg>
  );
}

/** A visible-label password input with a toggle that reveals what was typed. The toggle is a pressed/unpressed button. */
export function PasswordField(props: PasswordFieldProps): ReactNode {
  const [shown, setShown] = useState(false);
  const toggle = (
    <button
      type="button"
      className="auth-reveal"
      aria-label={t("auth.password.show")}
      aria-pressed={shown}
      onClick={() => {
        setShown((current) => !current);
      }}
    >
      <EyeIcon open={!shown} />
    </button>
  );
  return (
    <TextField {...props} hideLabel={false} type={shown ? "text" : "password"} trailing={toggle} />
  );
}
