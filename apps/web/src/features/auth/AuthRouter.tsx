import type { ReactNode } from "react";

import { isDesktopRuntime } from "../session/api/apiRuntime";
import { AuthGate } from "./AuthGate";
import { ForgotPage } from "./ForgotPage";
import { LoginPage } from "./LoginPage";
import { ResetPage } from "./ResetPage";
import { AUTH_ROUTES, HOME_PATH } from "./routes";
import { SessionsPage } from "./SessionsPage";
import { SignupPage } from "./SignupPage";
import { VerifyPage } from "./VerifyPage";

/** Pages reachable while signed out. Every other path, including the app itself, sits behind the gate. */
const PUBLIC_PAGES: Readonly<Record<string, () => ReactNode>> = {
  [AUTH_ROUTES.login]: () => <LoginPage />,
  [AUTH_ROUTES.signup]: () => <SignupPage />,
  [AUTH_ROUTES.forgot]: () => <ForgotPage />,
  [AUTH_ROUTES.reset]: () => <ResetPage />,
  [AUTH_ROUTES.verify]: () => <VerifyPage />,
};

/** Trailing slashes do not change the page: `/login/` is `/login`. */
export function normalizePath(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/u, "") : pathname;
}

export interface AuthRouterProps {
  /** The signed-in app. Rendered for every path that is not an auth page. */
  readonly children: ReactNode;
  /** Defaults to the address bar. Pages navigate with full loads, so it is read once per render. */
  readonly pathname?: string;
  /** What a signed-out visitor sees at the home path instead of the sign-in form. */
  readonly landing?: ReactNode;
}

/**
 * Path-based routing for the auth pages, with no router dependency: the pages link and redirect with full
 * page loads, so matching `location.pathname` is enough. Public pages render outside the gate; the sessions
 * page and the app render inside it. At the home path a signed-out visitor gets `landing` when one is given.
 */
export function AuthRouter({
  children,
  pathname = window.location.pathname,
  landing,
}: AuthRouterProps): ReactNode {
  if (isDesktopRuntime()) {
    // Desktop (ADR-046): one local learner, no accounts. Every path is the app; the loopback token is the proof.
    return children;
  }
  const path = normalizePath(pathname);
  const publicPage = PUBLIC_PAGES[path];
  if (publicPage !== undefined) {
    return publicPage();
  }
  const signedOut = path === HOME_PATH ? landing : undefined;
  return (
    <AuthGate signedOut={signedOut}>
      {path === AUTH_ROUTES.sessions ? <SessionsPage /> : children}
    </AuthGate>
  );
}
