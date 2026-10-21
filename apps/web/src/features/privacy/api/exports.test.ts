import { describe, expect, it } from "vitest";

import { jsonResponse, recordingFetch } from "../../../test/fakes";
import type { FetchLike } from "../../session/api/http";
import { PrivacyApiError } from "./http";
import { downloadExport, getExport, listExports, requestExport } from "./exports";

const EXPORT_ID = "5a6b7c8d-0000-4000-8000-0000000000e1";
// Carries characters that must be percent-encoded in a query string.
const SPECIAL_TOKEN = "tok+/=&x-0123456789abcdefABCDEF";
const SPECIAL_TOKEN_QUERY = "token=tok%2B%2F%3D%26x-0123456789abcdefABCDEF";
const SECRET_TOKEN = "SECRET0123456789abcdefABCDEF0123456789";

const QUEUED_JOB = {
  id: EXPORT_ID,
  status: "queued",
  format: "aporia-export/v1",
  requestedAt: "2026-10-20T10:00:00Z",
};

const READY_JOB = {
  ...QUEUED_JOB,
  status: "ready",
  progress: 1,
  download: { token: SPECIAL_TOKEN, expiresAt: "2026-10-20T10:07:11Z" },
};

function zipResponse(status: number, text: string): Response {
  return new Response(text, { status, headers: { "content-type": "application/zip" } });
}

// jsdom's Blob has no text() and is not accepted by Response, so the body is read with FileReader.
function readBlobText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const { result } = reader;
      if (typeof result === "string") {
        resolve(result);
      } else {
        reject(new Error("Blob was not read as text"));
      }
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error("Blob read failed"));
    };
    reader.readAsText(blob);
  });
}

describe("requestExport", () => {
  it("posts with no body and returns the accepted job", async () => {
    const { fetchImpl, calls } = recordingFetch(jsonResponse(202, QUEUED_JOB));
    const job = await requestExport(fetchImpl);
    expect(job.status).toBe("queued");
    expect(calls).toEqual([{ url: "/api/v1/me/export", method: "POST", body: undefined }]);
  });

  it("maps a 401 to a PrivacyApiError with status 401", async () => {
    const { fetchImpl } = recordingFetch(jsonResponse(401, {}));
    await expect(requestExport(fetchImpl)).rejects.toMatchObject({ status: 401 });
  });
});

describe("getExport", () => {
  it("gets the job by its encoded id and exposes the download token when ready", async () => {
    const { fetchImpl, calls } = recordingFetch(jsonResponse(200, READY_JOB));
    const job = await getExport(EXPORT_ID, fetchImpl);
    expect(job.download?.token).toBe(SPECIAL_TOKEN);
    expect(calls).toEqual([
      { url: `/api/v1/me/exports/${EXPORT_ID}`, method: "GET", body: undefined },
    ]);
  });

  it("maps a 404 for an unknown export to a PrivacyApiError", async () => {
    const { fetchImpl } = recordingFetch(jsonResponse(404, {}));
    await expect(getExport(EXPORT_ID, fetchImpl)).rejects.toBeInstanceOf(PrivacyApiError);
  });
});

describe("downloadExport", () => {
  it("returns the ZIP body as a Blob", async () => {
    const fetchImpl: FetchLike = () => Promise.resolve(zipResponse(200, "PK-bundle"));
    const blob = await downloadExport(EXPORT_ID, SPECIAL_TOKEN, fetchImpl);
    expect(blob.type).toBe("application/zip");
    expect(blob.size).toBe("PK-bundle".length);
    expect(await readBlobText(blob)).toBe("PK-bundle");
  });

  it("puts the token only in the query string, percent-encoded", async () => {
    const { fetchImpl, calls } = recordingFetch(zipResponse(200, "PK"));
    await downloadExport(EXPORT_ID, SPECIAL_TOKEN, fetchImpl);
    expect(calls).toEqual([
      {
        url: `/api/v1/me/exports/${EXPORT_ID}/download?${SPECIAL_TOKEN_QUERY}`,
        method: "GET",
        body: undefined,
      },
    ]);
  });

  it("sends the session cookie on the download request", async () => {
    const seen: RequestInit[] = [];
    const fetchImpl: FetchLike = (_url, init) => {
      seen.push(init ?? {});
      return Promise.resolve(zipResponse(200, "PK"));
    };
    await downloadExport(EXPORT_ID, SPECIAL_TOKEN, fetchImpl);
    expect(seen[0]).toMatchObject({ method: "GET", credentials: "include" });
  });

  it("throws a 410 without the token appearing in the error", async () => {
    const fetchImpl: FetchLike = () => Promise.resolve(jsonResponse(410, { title: "gone" }));
    const failure: unknown = await downloadExport(EXPORT_ID, SECRET_TOKEN, fetchImpl).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(PrivacyApiError);
    expect(failure).toMatchObject({ status: 410 });
    expect(String(failure)).not.toContain(SECRET_TOKEN);
    expect(JSON.stringify(failure)).not.toContain(SECRET_TOKEN);
  });

  it("throws a 404 for an unknown export without the token appearing in the error", async () => {
    const fetchImpl: FetchLike = () => Promise.resolve(jsonResponse(404, {}));
    const failure: unknown = await downloadExport(EXPORT_ID, SECRET_TOKEN, fetchImpl).catch(
      (error: unknown) => error,
    );
    expect(failure).toMatchObject({ status: 404 });
    expect(String(failure)).not.toContain(SECRET_TOKEN);
  });
});

describe("listExports", () => {
  it("reads one keyset page of past jobs with the cursor and the page size", async () => {
    const { fetchImpl, calls } = recordingFetch(
      jsonResponse(200, { items: [QUEUED_JOB], nextCursor: null }),
    );
    const page = await listExports({ limit: 5, cursor: "c1" }, fetchImpl);
    expect(page).toEqual({ items: [QUEUED_JOB], nextCursor: null });
    expect(calls).toEqual([
      { url: "/api/v1/me/exports?limit=5&cursor=c1", method: "GET", body: undefined },
    ]);
  });

  it("maps a 401 to a PrivacyApiError with status 401", async () => {
    const { fetchImpl } = recordingFetch(jsonResponse(401, {}));
    await expect(listExports({}, fetchImpl)).rejects.toMatchObject({ status: 401 });
  });
});
