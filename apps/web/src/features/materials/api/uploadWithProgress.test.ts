import { describe, expect, it } from "vitest";

import { ApiError } from "../../session/api/http";
import { UploadAbortedError, uploadWithProgress } from "./uploadWithProgress";

/** Just enough XMLHttpRequest to drive the upload by hand. */
class FakeXhr {
  method = "";
  url = "";
  withCredentials = false;
  status = 0;
  responseText = "";
  body: unknown = null;
  readonly headers = new Map<string, string>();
  readonly responseHeaders = new Map<string, string>();
  readonly upload: { onprogress: ((event: ProgressEvent) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;

  open(method: string, url: string): void {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(name: string, value: string): void {
    this.headers.set(name, value);
  }
  getResponseHeader(name: string): string | null {
    return this.responseHeaders.get(name) ?? null;
  }
  send(body: unknown): void {
    this.body = body;
  }
  abort(): void {
    this.onabort?.();
  }
  respond(status: number, body: unknown, headers: Record<string, string> = {}): void {
    this.status = status;
    this.responseText = JSON.stringify(body);
    Object.entries(headers).forEach(([name, value]) => this.responseHeaders.set(name, value));
    this.onload?.();
  }
}

function start(
  file: File,
  signal?: AbortSignal,
): { xhr: FakeXhr; result: ReturnType<typeof uploadWithProgress>; seen: (number | null)[] } {
  const xhr = new FakeXhr();
  const seen: (number | null)[] = [];
  const options = {
    createXhr: () => xhr as unknown as XMLHttpRequest,
    onProgress: (f: number | null) => {
      seen.push(f);
    },
  };
  const result = uploadWithProgress(file, signal === undefined ? options : { ...options, signal });
  return { xhr, result, seen };
}

const FILE = new File(["hello"], "Notas de clase.md", { type: "text/markdown" });

describe("uploadWithProgress", () => {
  it("sends the raw file with the same headers and cookie as uploadMaterial", () => {
    const { xhr } = start(FILE);
    expect(xhr.method).toBe("POST");
    expect(xhr.url).toBe("/api/v1/materials");
    expect(xhr.withCredentials).toBe(true);
    expect(xhr.headers.get("content-type")).toBe("text/markdown");
    expect(xhr.headers.get("x-filename")).toBe("Notas%20de%20clase.md");
    expect(xhr.body).toBe(FILE);
  });

  it("reports progress and tells new from duplicate", async () => {
    const created = start(FILE);
    created.xhr.upload.onprogress?.({
      lengthComputable: true,
      loaded: 5,
      total: 10,
    } as ProgressEvent);
    created.xhr.respond(202, { id: "m-1" });
    await expect(created.result).resolves.toMatchObject({ created: true, material: { id: "m-1" } });
    expect(created.seen).toEqual([0.5]);
    const duplicate = start(FILE);
    duplicate.xhr.respond(200, { id: "m-1" });
    await expect(duplicate.result).resolves.toMatchObject({ created: false });
  });

  it("turns a problem response into an ApiError with code and Retry-After", async () => {
    const { xhr, result } = start(FILE);
    xhr.respond(429, { type: "https://aporia.dev/problems/rate-limited" }, { "retry-after": "12" });
    const error = await result.catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 429, code: "rate-limited", retryAfterSeconds: 12 });
  });

  it("rejects with UploadAbortedError when the signal aborts", async () => {
    const controller = new AbortController();
    const { result } = start(FILE, controller.signal);
    controller.abort();
    await expect(result).rejects.toBeInstanceOf(UploadAbortedError);
  });
});
