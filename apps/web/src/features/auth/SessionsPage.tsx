import type { ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button, ConfirmPanel } from "../../design-system";
import { t } from "../../i18n/t";
import { AccountFrame } from "./AccountFrame";
import { AuthAlert, AuthNotice } from "./authParts";
import { listSessions, revokeOtherSessions } from "./authApi";
import type { AuthSession } from "./authApi";
import { authErrorMessage, formatWhen } from "./authMessages";
import { PersonalTokens } from "./PersonalTokens";

/** The learner's signed-in browsers, with a way to end every session except this one. */
export function SessionsPage(): ReactNode {
  const [sessions, setSessions] = useState<AuthSession[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (): Promise<void> => {
    try {
      setSessions(await listSessions());
    } catch (failure) {
      setError(authErrorMessage(failure));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const signOutOthers = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await revokeOtherSessions();
      setNotice(t("auth.sessions.signedOutOthers"));
      await load();
    } catch (failure) {
      setError(authErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  const otherCount = (sessions ?? []).filter((session) => !session.current).length;

  return (
    <AccountFrame title={t("auth.sessions.title")} lead={t("auth.sessions.lead")}>
      <section className="account-card" aria-labelledby="account-title">
        {error === null ? null : <AuthAlert message={error} />}
        {notice === null ? null : <AuthNotice message={notice} />}
        {sessions === null ? (
          <p role="status" className="account-card__quiet">
            {t("auth.sessions.loading")}
          </p>
        ) : (
          <SessionList sessions={sessions} />
        )}
        <SignOutOthers
          busy={busy}
          otherCount={otherCount}
          loaded={sessions !== null}
          onConfirm={() => {
            void signOutOthers();
          }}
        />
      </section>
      <PersonalTokens />
    </AccountFrame>
  );
}

interface SignOutOthersProps {
  readonly busy: boolean;
  readonly otherCount: number;
  readonly loaded: boolean;
  readonly onConfirm: () => void;
}

/** Ending the other sessions goes through an inline confirmation; focus returns to the button on cancel. */
function SignOutOthers({ busy, otherCount, loaded, onConfirm }: SignOutOthersProps): ReactNode {
  const [confirming, setConfirming] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  if (confirming) {
    return (
      <ConfirmPanel
        title={t("auth.sessions.confirmTitle")}
        body={<p>{t("auth.sessions.confirmBody")}</p>}
        confirmLabel={t("auth.sessions.confirm")}
        cancelLabel={t("auth.sessions.cancel")}
        busy={busy}
        onConfirm={() => {
          setConfirming(false);
          onConfirm();
        }}
        onCancel={() => {
          setConfirming(false);
          queueMicrotask(() => opener.current?.focus());
        }}
      />
    );
  }
  return (
    <div className="account-card__actions">
      <Button
        ref={opener}
        disabled={busy || otherCount === 0}
        onClick={() => {
          setConfirming(true);
        }}
      >
        {t("auth.sessions.signOutOthers")}
      </Button>
      {loaded && otherCount === 0 ? (
        <p className="account-card__quiet">{t("auth.sessions.noneOthers")}</p>
      ) : null}
    </div>
  );
}

interface SessionListProps {
  readonly sessions: readonly AuthSession[];
}

function SessionList({ sessions }: SessionListProps): ReactNode {
  return (
    <ul className="account-list">
      {sessions.map((session) => (
        <li
          key={session.id}
          className={session.current ? "account-row account-row--current" : "account-row"}
        >
          <span className="account-row__name">
            {session.current ? t("auth.sessions.current") : t("auth.sessions.other")}
          </span>{" "}
          <span className="account-row__meta">
            {t("auth.sessions.lastSeen", { when: formatWhen(session.lastSeenAt) })}
          </span>
        </li>
      ))}
    </ul>
  );
}
