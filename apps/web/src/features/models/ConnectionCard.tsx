import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import { Button, ConfirmPanel } from "../../design-system";
import { t } from "../../i18n/t";
import { formatDate } from "../../lib/format";
import type { ProviderConnection } from "./api";
import { providerLabel } from "./providers";
import { TierPicker } from "./TierPicker";
import type { ModelsControls, TestOutcome } from "./useModels";

interface CardProps {
  readonly item: ProviderConnection;
  readonly controls: ModelsControls;
}

interface ConnectionCardProps extends CardProps {
  /** The fallback-order controls, when the list can be reordered. */
  readonly order?: ReactNode;
}

function Facts({ item }: { readonly item: ProviderConnection }): ReactNode {
  return (
    <>
      <p className="privacy-meta">
        {t(`models.connection.${item.auth.method}`, {
          last4: item.last4,
          provider: providerLabel(item.provider),
        })}
      </p>
      {item.baseUrl === null ? null : (
        <p className="privacy-meta">{t("models.endpoint", { url: item.baseUrl })}</p>
      )}
      {item.validatedAt === null ? null : (
        <p className="privacy-meta">
          {t("models.checkedAt", { date: formatDate(item.validatedAt) })}
        </p>
      )}
      {item.routable ? null : <p className="privacy-meta">{t("models.voiceOnly")}</p>}
    </>
  );
}

function TestNote({ outcome }: { readonly outcome: TestOutcome | null }): ReactNode {
  if (outcome === null) {
    return null;
  }
  if (outcome.kind === "done") {
    const status = t(`models.status.${outcome.result.status}`);
    return (
      <p className="privacy-status" role="status">
        {t("models.testResult", { status, model: outcome.result.model })}
      </p>
    );
  }
  const text =
    outcome.kind === "limited"
      ? t("models.testLimited", { seconds: outcome.seconds })
      : t("models.testFailed");
  return (
    <p className="privacy-notice" role="alert">
      {text}
    </p>
  );
}

/** Test and delete for one connection. Deleting asks first; cancelling returns focus to the delete button. */
function useCardActions({ item, controls }: CardProps) {
  const [testing, setTesting] = useState(false);
  const [outcome, setOutcome] = useState<TestOutcome | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const runTest = (): void => {
    setTesting(true);
    setOutcome(null);
    void controls
      .test(item.provider)
      .then(setOutcome)
      .finally(() => {
        setTesting(false);
      });
  };
  const confirmDelete = (): void => {
    setDeleting(true);
    setDeleteFailed(false);
    void controls.remove(item.provider).then((removed) => {
      if (removed) return;
      setDeleting(false);
      setConfirming(false);
      setDeleteFailed(true);
    });
  };
  return {
    testing,
    outcome,
    runTest,
    confirming,
    setConfirming,
    deleting,
    deleteFailed,
    confirmDelete,
  };
}

function Actions(props: CardProps): ReactNode {
  const actions = useCardActions(props);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);
  useEffect(() => {
    if (wasConfirming.current && !actions.confirming) deleteRef.current?.focus();
    wasConfirming.current = actions.confirming;
  }, [actions.confirming]);
  const provider = providerLabel(props.item.provider);
  return (
    <>
      {actions.confirming ? (
        <ConfirmPanel
          title={t("models.deleteTitle", { provider })}
          body={t("models.deleteBody")}
          confirmLabel={t("models.deleteConfirm")}
          cancelLabel={t("models.cancel")}
          busy={actions.deleting}
          onConfirm={actions.confirmDelete}
          onCancel={() => {
            actions.setConfirming(false);
          }}
        />
      ) : (
        <div className="privacy-actions">
          {props.item.routable ? (
            <Button
              disabled={actions.testing}
              aria-busy={actions.testing}
              onClick={actions.runTest}
            >
              {actions.testing ? t("models.testing") : t("models.test")}
            </Button>
          ) : null}
          <Button
            ref={deleteRef}
            className="privacy-danger"
            onClick={() => {
              actions.setConfirming(true);
            }}
          >
            {t("models.delete")}
          </Button>
        </div>
      )}
      <TestNote outcome={actions.outcome} />
      {actions.deleteFailed ? (
        <p className="privacy-notice" role="alert">
          {t("models.deleteFailed")}
        </p>
      ) : null}
    </>
  );
}

/** One stored connection: who it is with, how it was made, whether it works, its models, and test and delete. */
export function ConnectionCard({ item, controls, order }: ConnectionCardProps): ReactNode {
  const titleId = `models-${item.provider}-title`;
  return (
    <li className="models-connection" aria-labelledby={titleId}>
      <div className="models-connection__head">
        <p className="models-connection__title" id={titleId}>
          {providerLabel(item.provider)}
        </p>
        <span className="models-status" data-status={item.status}>
          {t(`models.status.${item.status}`)}
        </span>
        {order}
      </div>
      <Facts item={item} />
      {item.routable ? (
        <TierPicker
          key={item.createdAt}
          item={item}
          onSave={(models) => controls.saveModels(item.provider, models)}
        />
      ) : null}
      <Actions item={item} controls={controls} />
    </li>
  );
}
