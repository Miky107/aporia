import type { ReactNode } from "react";

import { t } from "../../i18n/t";
import type { NewCredential, ProviderId } from "./api";
import { CredentialForm } from "./CredentialForm";
import { ProviderOAuthConnect } from "./ProviderOAuthConnect";
import {
  acceptsKey,
  connectsWithoutKey,
  offersOAuth,
  providerLabel,
  providerSpec,
  tosNoteKey,
} from "./providers";
import type { AddOutcome, OAuthState } from "./useModels";

/** The registry's notes as plain sentences: experimental, the plan it needs, and its terms note. */
export function ProviderNotes({ provider }: { readonly provider: ProviderId }): ReactNode {
  const spec = providerSpec(provider);
  const tos = tosNoteKey(provider);
  return (
    <>
      {spec?.experimental === true ? (
        <p className="privacy-meta">{t("models.note.experimental")}</p>
      ) : null}
      {spec?.plan === undefined ? null : (
        <p className="privacy-meta">{t("models.note.plan", { plan: spec.plan })}</p>
      )}
      {tos === undefined ? null : <p className="privacy-meta">{t(tos)}</p>}
    </>
  );
}

/** The registry's docs link: where to get a key, or for a local runtime, how to install it. */
function DocsLink({ provider }: { readonly provider: ProviderId }): ReactNode {
  const url = providerSpec(provider)?.docsUrl;
  if (url === undefined) return null;
  const name = providerLabel(provider);
  return (
    <p className="privacy-meta">
      <a className="privacy-link" href={url} target="_blank" rel="noopener noreferrer">
        {connectsWithoutKey(provider)
          ? t("models.form.docsLocal", { provider: name })
          : t("models.form.docsKey", { provider: name })}
      </a>
    </p>
  );
}

export interface ProviderFormProps {
  readonly provider: ProviderId;
  readonly oauth: OAuthState;
  readonly onConnectOAuth: (provider: ProviderId) => void;
  readonly onAdd: (input: NewCredential) => Promise<AddOutcome>;
}

/** One provider's connection, by the methods its registry entry offers: OAuth sign-in, a key, or a local address. */
export function ProviderForm({
  provider,
  oauth,
  onConnectOAuth,
  onAdd,
}: ProviderFormProps): ReactNode {
  const titleId = `models-form-${provider}-title`;
  const oauthOffered = offersOAuth(provider);
  const credential = acceptsKey(provider) || connectsWithoutKey(provider);
  return (
    <section className="models-form" aria-labelledby={titleId}>
      <h4 className="models-form__title" id={titleId}>
        {t("models.form.title", { provider: providerLabel(provider) })}
      </h4>
      <ProviderNotes provider={provider} />
      {oauthOffered ? (
        <ProviderOAuthConnect provider={provider} state={oauth} onConnect={onConnectOAuth} />
      ) : null}
      {oauthOffered && credential ? (
        <p className="models-form__or">{t("models.form.orKey")}</p>
      ) : null}
      <DocsLink provider={provider} />
      {credential ? <CredentialForm key={provider} provider={provider} onAdd={onAdd} /> : null}
    </section>
  );
}
