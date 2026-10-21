import type { ReactNode } from "react";

import { Button } from "../../design-system";
import { t } from "../../i18n/t";
import type { ProviderId } from "./api";
import { providerLabel } from "./providers";
import type { OAuthState } from "./useModels";

/** Where an OAuth round trip stands, for any provider. Shown at the top of the section, since the return lands there. */
export function OAuthStatusNote({ state }: { readonly state: OAuthState }): ReactNode {
  if (state.kind === "failed") {
    return (
      <p className="privacy-notice" role="alert">
        {state.reason === "expired" ? t("models.oauth.expired") : t("models.oauth.failed")}
      </p>
    );
  }
  if (state.kind !== "finishing" && state.kind !== "connected") {
    return null;
  }
  const provider = state.provider === undefined ? undefined : providerLabel(state.provider);
  const text =
    state.kind === "connected" && provider !== undefined
      ? t("models.oauth.connected", { provider })
      : provider === undefined
        ? t("models.oauth.finishingAny")
        : t("models.oauth.finishing", { provider });
  return (
    <p className="privacy-status" role="status">
      {text}
    </p>
  );
}

export interface ProviderOAuthConnectProps {
  readonly provider: ProviderId;
  readonly state: OAuthState;
  readonly onConnect: (provider: ProviderId) => void;
}

/**
 * The generic OAuth PKCE sign-in for any provider whose registry entry offers oauth_pkce: the server starts it under
 * /settings/providers/{provider}/oauth/start, and the key the provider issues is stored like a pasted one. Providers
 * whose terms forbid a sign-in are disabled in the registry and never reach the web.
 */
export function ProviderOAuthConnect({
  provider,
  state,
  onConnect,
}: ProviderOAuthConnectProps): ReactNode {
  const busy = state.kind === "connecting" || state.kind === "finishing";
  const label = providerLabel(provider);
  return (
    <div className="models-oauth">
      <p className="privacy-meta">{t("models.oauth.lead", { provider: label })}</p>
      <div className="privacy-actions">
        <Button
          variant="primary"
          disabled={busy}
          aria-busy={busy}
          onClick={() => {
            onConnect(provider);
          }}
        >
          {state.kind === "connecting"
            ? t("models.oauth.connecting", { provider: label })
            : t("models.oauth.connect", { provider: label })}
        </Button>
      </div>
      <p className="privacy-meta">{t("models.oauth.spendingHint", { provider: label })}</p>
    </div>
  );
}
