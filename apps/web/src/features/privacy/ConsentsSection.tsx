import type { ReactNode } from "react";

import { PageState } from "../../app/PageFrame";
import { t } from "../../i18n/t";
import { formatDate } from "../../lib/format";
import type { ConsentState } from "./api";
import { SignedOutNote } from "./SignedOutNote";
import { CONSENT_PURPOSES, useConsents } from "./useConsents";
import type { ConsentPurpose, ConsentsControls } from "./useConsents";

interface RowProps {
  readonly purpose: ConsentPurpose;
  readonly state: ConsentState | undefined;
  readonly controls: ConsentsControls;
}

function ConsentRow({ purpose, state, controls }: RowProps): ReactNode {
  const granted = state?.granted ?? false;
  const titleId = `consent-${purpose}-title`;
  const bodyId = `consent-${purpose}-body`;
  const saving = controls.saving === purpose;
  return (
    <li className="consent">
      <div className="consent__text">
        <p className="consent__title" id={titleId}>
          {t(`privacy.consent.${purpose}.title`)}
        </p>
        <p className="consent__body" id={bodyId}>
          {t(`privacy.consent.${purpose}.body`)}
        </p>
        <p className="consent__meta">
          {state === undefined
            ? t("privacy.consents.notChosen")
            : t("privacy.consents.recorded", {
                version: state.policyVersion,
                date: formatDate(state.recordedAt),
              })}
        </p>
        {controls.failed === purpose ? (
          <p className="privacy-notice" role="alert">
            {t("privacy.consents.saveFailed")}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        role="switch"
        className="consent__switch"
        aria-checked={granted}
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        aria-busy={saving}
        disabled={saving}
        onClick={() => {
          controls.toggle(purpose);
        }}
      >
        <span className="consent__track" aria-hidden="true">
          <span className="consent__thumb" />
        </span>
        <span className="consent__state" aria-hidden="true">
          {granted ? t("privacy.consents.on") : t("privacy.consents.off")}
        </span>
      </button>
    </li>
  );
}

function Body({ controls }: { readonly controls: ConsentsControls }): ReactNode {
  const { view } = controls;
  if (view.kind === "loading") {
    return (
      <p className="privacy-status" role="status">
        {t("privacy.consents.loading")}
      </p>
    );
  }
  if (view.kind === "error") {
    return view.signedOut ? (
      <SignedOutNote />
    ) : (
      <PageState
        kind="error"
        message={t("privacy.consents.loadFailed")}
        onRetry={controls.reload}
      />
    );
  }
  return (
    <ul className="consent-list">
      {CONSENT_PURPOSES.map((purpose) => (
        <ConsentRow
          key={purpose}
          purpose={purpose}
          state={view.states[purpose]}
          controls={controls}
        />
      ))}
    </ul>
  );
}

/** One switch per purpose, each with the policy version the choice was made under. */
export function ConsentsSection(): ReactNode {
  const controls = useConsents();
  return (
    <section className="page-section privacy-section" aria-labelledby="privacy-consents-title">
      <h2 id="privacy-consents-title">{t("privacy.consents.title")}</h2>
      <p className="page-section__lead">{t("privacy.consents.lead")}</p>
      <Body controls={controls} />
    </section>
  );
}
