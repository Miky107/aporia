import type { ReactNode } from "react";

import { PageState } from "../../app/PageFrame";
import { t } from "../../i18n/t";
import { SignedOutNote } from "../privacy/SignedOutNote";
import { AgentsSection } from "./AgentsSection";
import { ConnectedList } from "./ConnectedList";
import "./models.css";
import { OAuthStatusNote } from "./ProviderOAuthConnect";
import { AddProvider } from "./ProviderPicker";
import { useModels } from "./useModels";
import type { ModelsControls } from "./useModels";

function Body({ controls }: { readonly controls: ModelsControls }): ReactNode {
  const { view } = controls;
  if (view.kind === "loading") {
    return (
      <p className="privacy-status" role="status">
        {t("models.loading")}
      </p>
    );
  }
  if (view.kind === "error") {
    return view.signedOut ? (
      <SignedOutNote />
    ) : (
      <PageState kind="error" message={t("models.loadFailed")} onRetry={controls.retry} />
    );
  }
  return (
    <>
      <OAuthStatusNote state={controls.oauth} />
      <ConnectedList controls={controls} />
      <p className="privacy-meta">{t("models.noFallback")}</p>
      <AddProvider
        oauth={controls.oauth}
        onConnectOAuth={controls.connectOAuth}
        onAdd={controls.add}
      />
    </>
  );
}

const leavePage = (url: string): void => {
  window.location.assign(url);
};

export interface ModelsSectionProps {
  /** Where an OAuth sign-in sends the browser; tests replace it. */
  readonly navigate?: (url: string) => void;
}

/** Settings → Models: connected providers in fallback order, the registry's provider picker, and desktop agents. */
export function ModelsSection({ navigate = leavePage }: ModelsSectionProps): ReactNode {
  const controls = useModels(navigate);
  return (
    <section className="page-section account-page__section models" aria-labelledby="models-title">
      <h2 id="models-title">{t("models.title")}</h2>
      <p className="page-section__lead">{t("models.lead")}</p>
      <Body controls={controls} />
      <AgentsSection />
    </section>
  );
}
