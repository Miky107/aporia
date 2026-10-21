import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import { Button, ConfirmPanel } from "../../design-system";
import { t } from "../../i18n/t";
import { formatBytes, formatDate } from "../../lib/format";
import type { MaterialView } from "./api/types";
import { failureMessage, KIND_LABEL, STATUS_LABEL } from "./materialMessages";

export interface MaterialRowProps {
  readonly material: MaterialView;
  readonly highlight: boolean;
  /** Resolves once the material is gone; rejects when it could not be removed. */
  readonly onRemove: (material: MaterialView) => Promise<void>;
}

function metaLine(material: MaterialView): string {
  const parts = [
    t(KIND_LABEL[material.kind]),
    formatBytes(material.sizeBytes),
    t("materials.meta.added", { date: formatDate(material.createdAt) }),
  ];
  if (material.status === "ready") {
    parts.push(t("materials.meta.passages", { n: material.chunkCount }));
  }
  return parts.join(" · ");
}

function StatusLine({ material }: { readonly material: MaterialView }): ReactNode {
  return (
    <p className="material__status" data-status={material.status}>
      <span className="material__dot" aria-hidden="true" />
      <span>{t(STATUS_LABEL[material.status])}</span>
      {material.status === "failed" ? (
        <span className="material__why">{failureMessage(material.failureCode)}</span>
      ) : null}
    </p>
  );
}

interface RemoveConfirmProps {
  readonly title: string;
  readonly busy: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

function RemoveConfirm({ title, busy, onConfirm, onCancel }: RemoveConfirmProps): ReactNode {
  return (
    <div className="material__confirm">
      <ConfirmPanel
        title={t("materials.delete.title", { title })}
        body={t("materials.delete.body")}
        confirmLabel={t("materials.delete.confirm")}
        cancelLabel={t("materials.delete.cancel")}
        busy={busy}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    </div>
  );
}

/** One material: what it is, whether it can be used yet, and a guarded way to remove it. */
export function MaterialRow({ material, highlight, onRemove }: MaterialRowProps): ReactNode {
  const row = useRef<HTMLLIElement>(null);
  const removeButton = useRef<HTMLButtonElement>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const element = row.current;
    if (highlight && element !== null && "scrollIntoView" in element) {
      element.scrollIntoView({ block: "nearest" });
    }
  }, [highlight]);

  const close = (): void => {
    setConfirming(false);
    removeButton.current?.focus();
  };
  const confirm = (): void => {
    setBusy(true);
    setFailed(false);
    onRemove(material).catch(() => {
      setBusy(false);
      setFailed(true);
      close();
    });
  };
  return (
    <li ref={row} className="material" data-status={material.status} data-highlight={highlight}>
      <div className="material__body">
        <p className="material__title">{material.title}</p>
        <p className="material__meta">{metaLine(material)}</p>
        <StatusLine material={material} />
        {failed ? (
          <p className="material__error" role="alert">
            {t("materials.delete.failed", { title: material.title })}
          </p>
        ) : null}
      </div>
      <Button
        ref={removeButton}
        className="material__remove"
        aria-label={t("materials.deleteNamed", { title: material.title })}
        aria-expanded={confirming}
        onClick={() => {
          setConfirming(true);
        }}
      >
        {t("materials.delete")}
      </Button>
      {confirming ? (
        <RemoveConfirm title={material.title} busy={busy} onConfirm={confirm} onCancel={close} />
      ) : null}
    </li>
  );
}
