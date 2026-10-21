import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";

import type { MessageKey } from "../../i18n/en";
import { t } from "../../i18n/t";
import { AuthFrame } from "./AuthFrame";
import { AuthAlert, AuthLinkButton, AuthNotice } from "./authParts";
import { verifyEmail } from "./authApi";
import { ResendVerification } from "./ResendVerification";
import { AUTH_ROUTES, clearQueryParam, tokenFromUrl } from "./routes";

type VerifyOutcome = "pending" | "done" | "missing" | "failed";

const TITLES: Readonly<Record<VerifyOutcome, MessageKey>> = {
  pending: "auth.verify.pendingTitle",
  done: "auth.verify.doneTitle",
  missing: "auth.verify.missingTitle",
  failed: "auth.verify.failedTitle",
};

function BackToSignIn(): ReactNode {
  return <a href={AUTH_ROUTES.login}>{t("auth.backToSignIn")}</a>;
}

interface BrokenLinkProps {
  readonly message: MessageKey;
}

/** An unusable link: say why, then offer a fresh one for an address the learner types. */
function BrokenLink({ message }: BrokenLinkProps): ReactNode {
  return (
    <>
      <AuthAlert message={t(message)} />
      <p className="auth-panel__text auth-panel__text--quiet">{t("auth.verify.resendLead")}</p>
      <ResendVerification />
    </>
  );
}

function OutcomeBody({ outcome }: { readonly outcome: VerifyOutcome }): ReactNode {
  switch (outcome) {
    case "pending":
      return (
        <p role="status" className="auth-panel__text auth-pending">
          {t("auth.verify.pending")}
        </p>
      );
    case "done":
      return (
        <>
          <AuthNotice message={t("auth.verify.done")} />
          <AuthLinkButton href={AUTH_ROUTES.login}>{t("auth.signIn")}</AuthLinkButton>
        </>
      );
    case "missing":
      return <BrokenLink message="auth.verify.missing" />;
    case "failed":
      return <BrokenLink message="auth.verify.failed" />;
  }
}

/**
 * Verifies the email once per visit. StrictMode runs effects twice in development, so a ref records that the
 * request has started: a second run must not spend the one-time token again.
 */
export function VerifyPage(): ReactNode {
  const [token] = useState(() => tokenFromUrl());
  const [outcome, setOutcome] = useState<VerifyOutcome>(token === null ? "missing" : "pending");
  const started = useRef(false);

  useEffect(() => {
    if (token === null || started.current) {
      return;
    }
    started.current = true;
    clearQueryParam("token");
    verifyEmail({ token }).then(
      () => {
        setOutcome("done");
      },
      () => {
        setOutcome("failed");
      },
    );
  }, [token]);

  const footer = outcome === "missing" || outcome === "failed" ? <BackToSignIn /> : undefined;
  return (
    <AuthFrame title={t(TITLES[outcome])} footer={footer}>
      <OutcomeBody outcome={outcome} />
    </AuthFrame>
  );
}
