import { apiUrl, authorizeXhr } from "../../session/api/apiRuntime";
import { ApiError } from "../../session/api/http";
import type { MaterialAccepted, MaterialView } from "./types";

// Upload with progress. fetch cannot report upload progress, so this mirrors uploadMaterial (client.ts) over
// XMLHttpRequest: same path, raw body, Content-Type, percent-encoded X-Filename and session cookie.

const UPLOAD_PATH = "/materials";
const PROBLEM_TYPE_PREFIX = "https://aporia.dev/problems/";

/** Thrown when the caller aborts; distinct from an ApiError so the UI can stay quiet about it. */
export class UploadAbortedError extends Error {
  constructor() {
    super("upload aborted");
    this.name = "UploadAbortedError";
  }
}

export interface ProgressUploadOptions {
  /** Fraction sent, 0..1; null when the size is not computable. */
  readonly onProgress?: (fraction: number | null) => void;
  readonly signal?: AbortSignal;
  /** Test seam. */
  readonly createXhr?: () => XMLHttpRequest;
}

function problemCode(text: string): string | null {
  try {
    const body: unknown = JSON.parse(text);
    if (
      typeof body === "object" &&
      body !== null &&
      "type" in body &&
      typeof body.type === "string"
    ) {
      return body.type.startsWith(PROBLEM_TYPE_PREFIX)
        ? body.type.slice(PROBLEM_TYPE_PREFIX.length) || null
        : null;
    }
  } catch {
    // Not JSON: no code.
  }
  return null;
}

function retryAfter(xhr: XMLHttpRequest): number | null {
  const raw = xhr.getResponseHeader("retry-after");
  return raw !== null && /^\d+$/u.test(raw) ? Number(raw) : null;
}

function settle(xhr: XMLHttpRequest): MaterialAccepted {
  if (xhr.status !== 200 && xhr.status !== 202) {
    throw new ApiError(xhr.status, UPLOAD_PATH, {
      code: problemCode(xhr.responseText),
      retryAfterSeconds: retryAfter(xhr),
    });
  }
  return { created: xhr.status === 202, material: JSON.parse(xhr.responseText) as MaterialView };
}

/** POST /materials with upload progress. 202 is new, 200 is the existing identical material. */
export function uploadWithProgress(
  file: File,
  options: ProgressUploadOptions = {},
): Promise<MaterialAccepted> {
  const xhr = options.createXhr?.() ?? new XMLHttpRequest();
  return new Promise<MaterialAccepted>((resolve, reject) => {
    xhr.open("POST", apiUrl(UPLOAD_PATH));
    authorizeXhr(xhr);
    xhr.setRequestHeader("accept", "application/json");
    xhr.setRequestHeader("content-type", file.type === "" ? "application/octet-stream" : file.type);
    xhr.setRequestHeader("x-filename", encodeURIComponent(file.name));
    xhr.upload.onprogress = (event) => {
      options.onProgress?.(
        event.lengthComputable && event.total > 0 ? event.loaded / event.total : null,
      );
    };
    xhr.onload = () => {
      try {
        resolve(settle(xhr));
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    };
    xhr.onerror = () => {
      reject(new ApiError(0, UPLOAD_PATH));
    };
    xhr.onabort = () => {
      reject(new UploadAbortedError());
    };
    options.signal?.addEventListener("abort", () => {
      xhr.abort();
    });
    xhr.send(file);
  });
}
