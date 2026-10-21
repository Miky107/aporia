import type { MessageKey } from "../../i18n/en";
import { t } from "../../i18n/t";
import { ApiError } from "../session/api/http";
import type { MaterialKind, MaterialStatus } from "./api/types";

/** The upload cap the API enforces (25 MiB); checked before any byte is sent. */
export const MATERIAL_MAX_BYTES = 25 * 1024 * 1024;

const REJECTIONS: Readonly<Record<string, MessageKey>> = {
  "too-large": "materials.reject.tooLarge",
  "unsupported-type": "materials.reject.unsupportedType",
  empty: "materials.reject.empty",
  "url-invalid": "materials.reject.urlInvalid",
  "url-blocked": "materials.reject.urlBlocked",
  "fetch-failed": "materials.reject.fetchFailed",
  "git-url-not-allowed": "materials.reject.gitNotAllowed",
  "git-failed": "materials.reject.gitFailed",
};

const FAILURES: Readonly<Record<string, MessageKey>> = {
  "empty-document": "materials.failure.emptyDocument",
  "blob-missing": "materials.failure.blobMissing",
  "too-large": "materials.failure.tooLarge",
  "original-unreadable": "materials.failure.unreadable",
  "not-text": "materials.failure.notText",
  "not-utf8": "materials.failure.notUtf8",
  "parse-failed": "materials.failure.parseFailed",
  "too-many-pages": "materials.failure.tooManyPages",
  "embedding-unavailable": "materials.failure.embeddingUnavailable",
  "erasure-pending": "materials.failure.erasurePending",
};

export const STATUS_LABEL: Readonly<Record<MaterialStatus, MessageKey>> = {
  queued: "materials.status.queued",
  processing: "materials.status.processing",
  ready: "materials.status.ready",
  failed: "materials.status.failed",
};

export const KIND_LABEL: Readonly<Record<MaterialKind, MessageKey>> = {
  pdf: "materials.kind.pdf",
  html: "materials.kind.html",
  markdown: "materials.kind.markdown",
  text: "materials.kind.text",
  code: "materials.kind.code",
};

/** Why an import was refused, in plain words. Never the raw problem code. */
export function rejectionMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return t("materials.reject.generic");
  }
  if (error.status === 429) {
    return error.retryAfterSeconds === null
      ? t("materials.reject.rateLimited")
      : t("materials.reject.rateLimitedSeconds", { seconds: error.retryAfterSeconds });
  }
  if (error.status === 413) {
    return t("materials.reject.tooLarge");
  }
  const key = error.code === null ? undefined : REJECTIONS[error.code];
  return t(key ?? "materials.reject.generic");
}

/** Why a material could not be read, from its failureCode. Unknown codes get a calm generic line. */
export function failureMessage(code: string | null): string {
  const key = code === null ? undefined : FAILURES[code];
  return t(key ?? "materials.failure.generic");
}

/** Still being read: the list keeps polling while any material is in one of these states. */
export function isSettling(status: MaterialStatus): boolean {
  return status === "queued" || status === "processing";
}
