import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

import { Button, ConfirmPanel } from "../../design-system";
import { t } from "../../i18n/t";
import { formatDate, formatDateTime } from "../../lib/format";
import { listErasures } from "./api";
import type { Erasure } from "./api";
import { PastItems } from "./PastItems";
import { SignedOutNote } from "./SignedOutNote";
import { useErasure } from "./useErasure";
import type { ErasureControls, ErasureView } from "./useErasure";
import { usePastItems } from "./usePastItems";

type RecordView = Extract<ErasureView, { kind: "record" }>;

function Confirm({ controls }: { readonly controls: ErasureControls }): ReactNode {
  const phrase = t("privacy.erase.phrase");
  return (
    <ConfirmPanel
      title={t("privacy.erase.confirmTitle")}
      body={
        <ul className="privacy-list">
          <li>{t("privacy.erase.confirmSignOut")}</li>
          <li>{t("privacy.erase.confirmGrace")}</li>
          <li>{t("privacy.erase.confirmCopy")}</li>
        </ul>
      }
      confirmLabel={t("privacy.erase.confirm")}
      cancelLabel={t("privacy.erase.cancelConfirm")}
      phrase={{ label: t("privacy.erase.phraseLabel", { phrase: `"${phrase}"` }), value: phrase }}
      busy={controls.view.kind === "requesting"}
      onConfirm={controls.confirm}
      onCancel={controls.close}
    />
  );
}

function Pending({
  controls,
  view,
}: {
  readonly controls: ErasureControls;
  readonly view: RecordView;
}): ReactNode {
  return (
    <>
      <p className="privacy-status privacy-status--strong">
        {t("privacy.erase.pending", { date: formatDateTime(view.graceUntil) })}
      </p>
      {controls.signedOut ? (
        <>
          <p className="privacy-meta">{t("privacy.erase.pendingSignedOut")}</p>
          <SignedOutNote message="privacy.erase.cancelSignedOut" />
        </>
      ) : (
        <div className="privacy-actions privacy-actions--start">
          <Button variant="primary" disabled={controls.cancelling} onClick={controls.cancel}>
            {controls.cancelling ? t("privacy.erase.cancelling") : t("privacy.erase.cancel")}
          </Button>
        </div>
      )}
    </>
  );
}

function RecordBody({
  controls,
  view,
}: {
  readonly controls: ErasureControls;
  readonly view: RecordView;
}): ReactNode {
  if (view.status === "pending") {
    return <Pending controls={controls} view={view} />;
  }
  return (
    <p className="privacy-status privacy-status--strong">
      {view.status === "completed" ? t("privacy.erase.completed") : t("privacy.erase.cancelled")}
    </p>
  );
}

/** The list follows the record on screen: a new request, a cancellation or a reload reads the first page again. */
function historyKey(view: ErasureView): string {
  return view.kind === "record" ? `${view.id}:${view.status}` : "";
}

function describeErasure(erasure: Erasure): string {
  return t("privacy.erase.historyItem", {
    scope: t(`privacy.erase.scope.${erasure.scope}`),
    date: formatDate(erasure.requestedAt),
    status: t(`privacy.erase.status.${erasure.status}`),
  });
}

function ErasureHistory({ refreshKey }: { readonly refreshKey: string }): ReactNode {
  const controls = usePastItems(listErasures, refreshKey);
  return (
    <PastItems
      title={t("privacy.erase.history")}
      controls={controls}
      keyOf={(erasure) => erasure.id}
      describe={describeErasure}
    />
  );
}

/** Closing the account. It always goes through a typed confirmation and says plainly what happens and when. */
export function ErasureSection(): ReactNode {
  const controls = useErasure();
  const startRef = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);
  const { view } = controls;
  const confirming = view.kind === "confirm" || view.kind === "requesting";
  useEffect(() => {
    if (wasConfirming.current && view.kind === "idle") {
      startRef.current?.focus();
    }
    wasConfirming.current = confirming;
  }, [confirming, view.kind]);
  return (
    <section className="page-section privacy-section" aria-labelledby="privacy-erase-title">
      <h2 id="privacy-erase-title">{t("privacy.erase.title")}</h2>
      <p className="page-section__lead">{t("privacy.erase.lead")}</p>
      {view.kind === "idle" ? (
        <div className="privacy-actions privacy-actions--start">
          <Button ref={startRef} className="privacy-danger" onClick={controls.open}>
            {t("privacy.erase.start")}
          </Button>
        </div>
      ) : null}
      {confirming ? <Confirm controls={controls} /> : null}
      <div aria-live="polite">
        {view.kind === "record" ? <RecordBody controls={controls} view={view} /> : null}
        {controls.notice === null ? null : <p className="privacy-notice">{t(controls.notice)}</p>}
      </div>
      {controls.signedOut ? null : <ErasureHistory refreshKey={historyKey(view)} />}
    </section>
  );
}
