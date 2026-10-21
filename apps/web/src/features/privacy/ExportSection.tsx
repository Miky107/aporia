import type { ReactNode } from "react";

import { Button } from "../../design-system";
import { t } from "../../i18n/t";
import { formatBytes, formatDate } from "../../lib/format";
import { listExports } from "./api";
import type { ExportJob } from "./api";
import { PastItems } from "./PastItems";
import { SignedOutNote } from "./SignedOutNote";
import { useExport } from "./useExport";
import type { ExportControls, ExportView } from "./useExport";
import { usePastItems } from "./usePastItems";

function Progress({ job }: { readonly job: ExportJob }): ReactNode {
  const value =
    job.status === "running" && typeof job.progress === "number"
      ? Math.round(job.progress * 100)
      : null;
  let message = t("privacy.export.queued");
  if (job.status === "running") {
    message =
      value === null
        ? t("privacy.export.runningPlain")
        : t("privacy.export.running", { percent: value });
  }
  return (
    <div className="privacy-progress">
      <p className="privacy-status">{message}</p>
      <div
        className="privacy-progress__track"
        role="progressbar"
        aria-label={t("privacy.export.progress")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value ?? undefined}
        data-indeterminate={value === null}
      >
        <span
          className="privacy-progress__bar"
          style={value === null ? undefined : { width: `${String(value)}%` }}
        />
      </div>
    </div>
  );
}

function readyMeta(job: ExportJob): string {
  const until = job.download?.expiresAt ?? job.expiresAt ?? null;
  if (until === null) {
    return "";
  }
  return job.sizeBytes === undefined || job.sizeBytes === null
    ? t("privacy.export.readyUntil", { date: formatDate(until) })
    : t("privacy.export.readyMeta", { size: formatBytes(job.sizeBytes), date: formatDate(until) });
}

function Ready({
  controls,
  job,
}: {
  readonly controls: ExportControls;
  readonly job: ExportJob;
}): ReactNode {
  if (controls.downloaded || job.download === undefined) {
    return (
      <>
        <p className="privacy-status">{t("privacy.export.downloaded")}</p>
        <div className="privacy-actions">
          <Button onClick={controls.request}>{t("privacy.export.again")}</Button>
        </div>
      </>
    );
  }
  return (
    <>
      <p className="privacy-status privacy-status--strong">{t("privacy.export.ready")}</p>
      <p className="privacy-meta">{readyMeta(job)}</p>
      <div className="privacy-actions">
        <Button variant="primary" disabled={controls.downloading} onClick={controls.download}>
          {controls.downloading ? t("privacy.export.downloading") : t("privacy.export.download")}
        </Button>
      </div>
    </>
  );
}

function Ended({
  message,
  action,
  onAction,
}: {
  readonly message: string;
  readonly action: string;
  readonly onAction: () => void;
}): ReactNode {
  return (
    <>
      <p className="privacy-status">{message}</p>
      <div className="privacy-actions">
        <Button variant="primary" onClick={onAction}>
          {action}
        </Button>
      </div>
    </>
  );
}

function JobBody({
  controls,
  job,
}: {
  readonly controls: ExportControls;
  readonly job: ExportJob;
}): ReactNode {
  switch (job.status) {
    case "queued":
    case "running":
      return <Progress job={job} />;
    case "ready":
      return <Ready controls={controls} job={job} />;
    case "failed":
      return (
        <Ended
          message={t("privacy.export.failed")}
          action={t("privacy.export.retry")}
          onAction={controls.request}
        />
      );
    case "expired":
      return (
        <Ended
          message={t("privacy.export.expired")}
          action={t("privacy.export.again")}
          onAction={controls.request}
        />
      );
  }
}

function Body({ controls }: { readonly controls: ExportControls }): ReactNode {
  const { view } = controls;
  if (view.kind === "job") {
    return <JobBody controls={controls} job={view.job} />;
  }
  if (view.kind === "checking") {
    return <p className="privacy-status">{t("privacy.export.runningPlain")}</p>;
  }
  return (
    <div className="privacy-actions privacy-actions--start">
      <Button variant="primary" disabled={view.kind === "requesting"} onClick={controls.request}>
        {view.kind === "requesting" ? t("privacy.export.requesting") : t("privacy.export.request")}
      </Button>
    </div>
  );
}

/** The list follows the job on screen: a new job or a new status reads the first page again. */
function historyKey(view: ExportView): string {
  return view.kind === "job" ? `${view.job.id}:${view.job.status}` : "";
}

function describeJob(job: ExportJob): string {
  return t("privacy.export.historyItem", {
    date: formatDate(job.requestedAt),
    status: t(`privacy.export.status.${job.status}`),
  });
}

function ExportHistory({ refreshKey }: { readonly refreshKey: string }): ReactNode {
  const controls = usePastItems(listExports, refreshKey);
  return (
    <PastItems
      title={t("privacy.export.history")}
      controls={controls}
      keyOf={(job) => job.id}
      describe={describeJob}
    />
  );
}

/** A copy of everything the person made, as one ZIP. Progress is announced politely; nothing else moves. */
export function ExportSection(): ReactNode {
  const controls = useExport();
  return (
    <section className="page-section privacy-section" aria-labelledby="privacy-export-title">
      <h2 id="privacy-export-title">{t("privacy.export.title")}</h2>
      <p className="page-section__lead">{t("privacy.export.lead")}</p>
      <div aria-live="polite">
        {controls.signedOut ? <SignedOutNote /> : <Body controls={controls} />}
        {controls.notice === null ? null : <p className="privacy-notice">{t(controls.notice)}</p>}
      </div>
      {controls.signedOut ? null : <ExportHistory refreshKey={historyKey(controls.view)} />}
    </section>
  );
}
