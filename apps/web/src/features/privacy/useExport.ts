import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

import type { MessageKey } from "../../i18n/en";
import { usePolling } from "../../lib/usePolling";
import { downloadExport, getExport, PrivacyApiError, requestExport } from "./api";
import type { ExportJob } from "./api";
import { readExportId, writeExportId } from "./privacyStorage";

export type ExportView =
  | { readonly kind: "idle" }
  | { readonly kind: "checking"; readonly id: string }
  | { readonly kind: "requesting" }
  | { readonly kind: "job"; readonly job: ExportJob };

export interface ExportControls {
  readonly view: ExportView;
  readonly notice: MessageKey | null;
  readonly signedOut: boolean;
  readonly downloading: boolean;
  readonly downloaded: boolean;
  readonly request: () => void;
  readonly download: () => void;
}

/** Saves a Blob through a temporary object URL; the URL is released right after the click. */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function isOpen(view: ExportView): boolean {
  if (view.kind === "checking") {
    return true;
  }
  return view.kind === "job" && (view.job.status === "queued" || view.job.status === "running");
}

function statusOf(error: unknown): number | null {
  return error instanceof PrivacyApiError ? error.status : null;
}

/** Remembers the job only while it may still change or be downloaded; failed and expired jobs are forgotten. */
function remember(job: ExportJob): void {
  writeExportId(job.status === "failed" || job.status === "expired" ? null : job.id);
}

interface DownloadControls {
  readonly downloading: boolean;
  readonly downloaded: boolean;
  readonly setDownloaded: (value: boolean) => void;
  readonly download: () => void;
}

/** One download per token: success forgets the job; a 410 means the copy is gone and reads as expired. */
function useDownload(
  viewRef: RefObject<ExportView>,
  setView: (view: ExportView) => void,
  fail: (error: unknown, key: MessageKey) => void,
): DownloadControls {
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const download = useCallback(() => {
    const current = viewRef.current;
    if (current.kind !== "job" || current.job.download === undefined) {
      return;
    }
    const { job } = current;
    setDownloading(true);
    downloadExport(job.id, current.job.download.token)
      .then(
        (blob) => {
          saveBlob(blob, `aporia-export-${job.id}.zip`);
          writeExportId(null);
          setDownloaded(true);
        },
        (error: unknown) => {
          if (statusOf(error) === 410) {
            writeExportId(null);
            setView({ kind: "job", job: { ...job, status: "expired" } });
          } else {
            fail(error, "privacy.export.error");
          }
        },
      )
      .finally(() => {
        setDownloading(false);
      });
  }, [viewRef, setView, fail]);
  return { downloading, downloaded, setDownloaded, download };
}

/** The data export: request, follow progress by polling, then download once. A reload resumes the job in flight. */
export function useExport(): ExportControls {
  const [view, setView] = useState<ExportView>(() => {
    const id = readExportId();
    return id === null ? { kind: "idle" } : { kind: "checking", id };
  });
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const viewRef = useRef(view);
  viewRef.current = view;

  const fail = useCallback((error: unknown, key: MessageKey) => {
    const status = statusOf(error);
    if (status === 401) {
      setSignedOut(true);
    } else if (status === 404) {
      writeExportId(null);
      setView({ kind: "idle" });
    } else {
      setNotice(key);
    }
  }, []);

  const tick = useCallback(async () => {
    const current = viewRef.current;
    const id =
      current.kind === "checking" ? current.id : current.kind === "job" ? current.job.id : null;
    if (id === null) {
      return;
    }
    try {
      const job = await getExport(id);
      remember(job);
      setNotice(null);
      setView({ kind: "job", job });
    } catch (error) {
      fail(error, "privacy.export.checkFailed");
    }
  }, [fail]);

  usePolling(tick, isOpen(view) && !signedOut);

  useEffect(() => {
    if (viewRef.current.kind === "checking") {
      void tick();
    }
  }, [tick]);

  const { downloading, downloaded, setDownloaded, download } = useDownload(viewRef, setView, fail);

  const request = useCallback(() => {
    setView({ kind: "requesting" });
    setNotice(null);
    setDownloaded(false);
    requestExport().then(
      (job) => {
        remember(job);
        setView({ kind: "job", job });
      },
      (error: unknown) => {
        setView({ kind: "idle" });
        fail(error, "privacy.export.error");
      },
    );
  }, [fail, setDownloaded]);

  return { view, notice, signedOut, downloading, downloaded, request, download };
}
