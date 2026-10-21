import type { ReactNode } from "react";
import { useEffect } from "react";

import { BrandMark } from "../../design-system/icons";
import { t } from "../../i18n/t";
import { isDesktopRuntime } from "../session/api/apiRuntime";
import "./auth.css";
import { LoginPage } from "./LoginPage";
import { useAuth } from "./useAuth";

export interface AuthGateProps {
  readonly children: ReactNode;
  /** Shown in place of the children when signed out; the inline sign-in form by default. */
  readonly signedOut?: ReactNode;
}

/**
 * Wraps the protected part of the app. Nothing behind it renders until the session check says signed in;
 * when signed out, `signedOut` (the sign-in form unless the router passes the landing page) renders in its place.
 */
export function AuthGate(props: AuthGateProps): ReactNode {
  return isDesktopRuntime() ? props.children : <SessionGate {...props} />;
}

function SessionGate({ children, signedOut }: AuthGateProps): ReactNode {
  const { status, refresh } = useAuth();

  useEffect(() => {
    if (status === "unknown") {
      void refresh();
    }
  }, [status, refresh]);

  if (status === "unknown") {
    return (
      <div className="auth-checking">
        <BrandMark />
        <p role="status">{t("auth.gate.checking")}</p>
      </div>
    );
  }
  if (status === "signedOut") {
    return signedOut ?? <LoginPage inline />;
  }
  return children;
}
