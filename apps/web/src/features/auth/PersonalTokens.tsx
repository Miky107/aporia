import type { ReactNode, SyntheticEvent } from "react";
import { useCallback, useEffect, useState } from "react";

import { Button, TextField } from "../../design-system";
import { t } from "../../i18n/t";
import { AuthAlert, AuthNotice } from "./authParts";
import { createPersonalToken, listPersonalTokens, revokePersonalToken } from "./authApi";
import type { AuthPersonalToken } from "./authApi";
import { authErrorMessage, formatWhen } from "./authMessages";

type Scope = "read" | "write";

/** The API's read and write scopes, from the two checkboxes. */
function scopesOf(read: boolean, write: boolean): Scope[] {
  const scopes: Scope[] = [];
  if (read) {
    scopes.push("read");
  }
  if (write) {
    scopes.push("write");
  }
  return scopes;
}

/** Create and revoke personal access tokens for non-browser clients. The secret is shown once, on creation. */
export function PersonalTokens(): ReactNode {
  const [tokens, setTokens] = useState<AuthPersonalToken[] | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    try {
      setTokens(await listPersonalTokens());
    } catch (failure) {
      setError(authErrorMessage(failure));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onCreated = (token: string): void => {
    setSecret(token);
    setNotice(null);
    setError(null);
    void load();
  };

  const revoke = async (id: string): Promise<void> => {
    setNotice(null);
    setError(null);
    try {
      await revokePersonalToken(id);
      setNotice(t("auth.tokens.revoked"));
      await load();
    } catch (failure) {
      setError(authErrorMessage(failure));
    }
  };

  return (
    <section className="account-card" aria-labelledby="tokens-heading">
      <h2 id="tokens-heading" className="account-card__title">
        {t("auth.tokens.title")}
      </h2>
      <p className="account-card__quiet">{t("auth.tokens.lead")}</p>
      {notice === null ? null : <AuthNotice message={notice} />}
      {error === null ? null : <AuthAlert message={error} />}
      {secret === null ? null : (
        <SecretOnce
          secret={secret}
          onDismiss={() => {
            setSecret(null);
          }}
        />
      )}
      <TokenCreateForm onCreated={onCreated} />
      {tokens === null ? null : (
        <TokenList
          tokens={tokens}
          onRevoke={(id) => {
            void revoke(id);
          }}
        />
      )}
    </section>
  );
}

interface SecretOnceProps {
  readonly secret: string;
  readonly onDismiss: () => void;
}

function SecretOnce({ secret, onDismiss }: SecretOnceProps): ReactNode {
  const [copied, setCopied] = useState(false);
  const copy = (): void => {
    void navigator.clipboard.writeText(secret).then(() => {
      setCopied(true);
    });
  };
  return (
    <div className="account-secret">
      <p role="status">{t("auth.tokens.secret")}</p>
      <code className="account-secret__value">{secret}</code>
      <div className="account-card__actions">
        <Button variant="primary" onClick={copy}>
          {copied ? t("auth.tokens.copied") : t("auth.tokens.copy")}
        </Button>
        <Button onClick={onDismiss}>{t("auth.tokens.dismiss")}</Button>
      </div>
    </div>
  );
}

interface ScopeFieldsProps {
  readonly read: boolean;
  readonly write: boolean;
  readonly onRead: (checked: boolean) => void;
  readonly onWrite: (checked: boolean) => void;
}

function ScopeFields({ read, write, onRead, onWrite }: ScopeFieldsProps): ReactNode {
  return (
    <fieldset className="account-scopes">
      <legend>{t("auth.tokens.scopes")}</legend>
      <label>
        <input
          type="checkbox"
          checked={read}
          onChange={(event) => {
            onRead(event.target.checked);
          }}
        />
        {t("auth.tokens.read")}
      </label>
      <label>
        <input
          type="checkbox"
          checked={write}
          onChange={(event) => {
            onWrite(event.target.checked);
          }}
        />
        {t("auth.tokens.write")}
      </label>
    </fieldset>
  );
}

interface TokenCreateFormProps {
  readonly onCreated: (secret: string) => void;
}

function TokenCreateForm({ onCreated }: TokenCreateFormProps): ReactNode {
  const [name, setName] = useState("");
  const [read, setRead] = useState(true);
  const [write, setWrite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scopes = scopesOf(read, write);

  const submit = async (event: SyntheticEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const created = await createPersonalToken({ name: name.trim(), scopes });
      setName("");
      onCreated(created.token);
    } catch (failure) {
      setError(authErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="auth-form account-create"
      onSubmit={(event) => {
        void submit(event);
      }}
    >
      <TextField
        label={t("auth.tokens.name")}
        hideLabel={false}
        name="name"
        maxLength={80}
        required
        value={name}
        onChange={(event) => {
          setName(event.target.value);
        }}
      />
      <ScopeFields read={read} write={write} onRead={setRead} onWrite={setWrite} />
      {error === null ? null : <AuthAlert message={error} />}
      <Button
        variant="primary"
        type="submit"
        disabled={busy || scopes.length === 0}
        className="auth-submit"
      >
        {busy ? t("auth.busy") : t("auth.tokens.create")}
      </Button>
    </form>
  );
}

interface TokenListProps {
  readonly tokens: readonly AuthPersonalToken[];
  readonly onRevoke: (id: string) => void;
}

function TokenList({ tokens, onRevoke }: TokenListProps): ReactNode {
  const active = tokens.filter((token) => !token.revokedAt);
  if (active.length === 0) {
    return <p className="account-card__quiet">{t("auth.tokens.empty")}</p>;
  }
  return (
    <ul className="account-list">
      {active.map((token) => (
        <TokenRow key={token.id} token={token} onRevoke={onRevoke} />
      ))}
    </ul>
  );
}

interface TokenRowProps {
  readonly token: AuthPersonalToken;
  readonly onRevoke: (id: string) => void;
}

/** Revoking breaks every tool using the token, so the first click only asks to confirm. */
function TokenRow({ token, onRevoke }: TokenRowProps): ReactNode {
  const [confirming, setConfirming] = useState(false);
  return (
    <li className="account-row">
      <span className="account-row__name">{token.name}</span>{" "}
      <span className="account-row__tag">{token.scopes.join(", ")}</span>{" "}
      <span className="account-row__meta">
        {token.lastUsedAt
          ? t("auth.tokens.lastUsed", { when: formatWhen(token.lastUsedAt) })
          : t("auth.tokens.neverUsed")}
      </span>{" "}
      {confirming ? (
        <span className="account-row__confirm" role="group">
          <span>{t("auth.tokens.confirmRevoke", { name: token.name })}</span>{" "}
          <Button
            variant="primary"
            onClick={() => {
              onRevoke(token.id);
            }}
          >
            {t("auth.tokens.confirm")}
          </Button>{" "}
          <Button
            onClick={() => {
              setConfirming(false);
            }}
          >
            {t("auth.tokens.cancel")}
          </Button>
        </span>
      ) : (
        <Button
          aria-label={t("auth.tokens.revokeNamed", { name: token.name })}
          onClick={() => {
            setConfirming(true);
          }}
        >
          {t("auth.tokens.revoke")}
        </Button>
      )}
    </li>
  );
}
