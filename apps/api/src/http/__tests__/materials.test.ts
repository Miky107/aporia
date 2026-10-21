import { describe, expect, it } from "vitest";
import {
  MaterialRejected,
  type MaterialRejectionCode,
} from "../../application/materials/errors.js";
import { API_BASE_PATH } from "../route.js";
import {
  FakeMaterials,
  OWNER,
  PDF,
  PDF_BYTES,
  buildApp,
  expectProblem,
  jsonHeaders,
  send,
} from "./materials.harness.js";

describe("POST /v1/materials (raw upload)", () => {
  it("streams the body to the service and answers 202 with a Location", async () => {
    const service = new FakeMaterials();
    const app = buildApp(service);
    const res = await send(app, "POST", "/materials", {
      headers: { "content-type": PDF, "x-filename": "Calc%20notes.pdf" },
      body: PDF_BYTES,
    });
    expect(res.status).toBe(202);
    expect(res.body).toMatchObject({ kind: "pdf", origin: "upload", status: "queued" });
    expect(res.headers.get("location")).toBe(
      `${API_BASE_PATH}/materials/${String(res.body["id"])}`,
    );
    expect(service.uploads).toEqual([
      { ownerId: OWNER, filename: "Calc notes.pdf", contentType: PDF, bytes: PDF_BYTES.length },
    ]);
  });

  it("answers 200 without a Location when the owner already has the content", async () => {
    const service = new FakeMaterials();
    service.duplicate = true;
    const res = await send(buildApp(service), "POST", "/materials", {
      headers: { "content-type": PDF },
      body: PDF_BYTES,
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
    expect(res.body).toMatchObject({ kind: "pdf" });
  });

  it("passes no filename when the header is missing or blank", async () => {
    const service = new FakeMaterials();
    const app = buildApp(service);
    await send(app, "POST", "/materials", { headers: { "content-type": PDF }, body: PDF_BYTES });
    await send(app, "POST", "/materials", {
      headers: { "content-type": PDF, "x-filename": "   " },
      body: PDF_BYTES,
    });
    expect(service.uploads.map((upload) => upload.filename)).toEqual([undefined, undefined]);
  });

  it("answers 400 for a filename that is not valid percent-encoding, without calling the service", async () => {
    const service = new FakeMaterials();
    const res = await send(buildApp(service), "POST", "/materials", {
      headers: { "content-type": PDF, "x-filename": "%E0%A4%A" },
      body: PDF_BYTES,
    });
    expectProblem(res, 400, "invalid-filename");
    expect(service.uploads).toEqual([]);
  });
});

describe("POST /v1/materials (refusals)", () => {
  it("answers 400 when the request has no body", async () => {
    const service = new FakeMaterials();
    const res = await send(buildApp(service), "POST", "/materials", {
      headers: { "content-type": PDF },
    });
    expectProblem(res, 400, "empty-body");
    expect(service.uploads).toEqual([]);
  });

  it("maps each upload refusal to its status and problem type", async () => {
    const cases: readonly { readonly code: MaterialRejectionCode; readonly status: number }[] = [
      { code: "too-large", status: 413 },
      { code: "unsupported-type", status: 415 },
      { code: "empty", status: 422 },
    ];
    const service = new FakeMaterials();
    const app = buildApp(service);
    for (const { code, status } of cases) {
      service.failure = new MaterialRejected(code, `refused: ${code}`);
      const res = await send(app, "POST", "/materials", {
        headers: { "content-type": PDF },
        body: PDF_BYTES,
      });
      expectProblem(res, status, code);
      expect(typeof res.body["title"]).toBe("string");
    }
  });

  it("answers 401 for an anonymous caller before reading the body", async () => {
    const service = new FakeMaterials();
    const res = await send(buildApp(service), "POST", "/materials", {
      user: null,
      headers: { "content-type": PDF },
      body: PDF_BYTES,
    });
    expectProblem(res, 401, "unauthorized");
    expect(service.uploads).toEqual([]);
  });

  it("answers 403 to a read-only personal access token", async () => {
    const service = new FakeMaterials();
    const res = await send(buildApp(service), "POST", "/materials", {
      readOnly: true,
      headers: { "content-type": PDF },
      body: PDF_BYTES,
    });
    expectProblem(res, 403, "insufficient-scope");
    expect(service.uploads).toEqual([]);
  });
});

describe("POST /v1/materials/url", () => {
  it("imports the trimmed address and answers 202 with a Location", async () => {
    const service = new FakeMaterials();
    const res = await send(buildApp(service), "POST", "/materials/url", {
      headers: jsonHeaders(),
      body: JSON.stringify({ url: "  https://example.com/notes/integrals  " }),
    });
    expect(res.status).toBe(202);
    expect(res.headers.get("location")).toBe(
      `${API_BASE_PATH}/materials/${String(res.body["id"])}`,
    );
    expect(service.imports).toEqual([
      { kind: "url", ownerId: OWNER, input: "https://example.com/notes/integrals" },
    ]);
  });

  it("answers 422 for a blocked address and 502 for a failed fetch", async () => {
    const service = new FakeMaterials();
    const app = buildApp(service);
    const body = JSON.stringify({ url: "https://10.0.0.1/notes" });
    service.failure = new MaterialRejected("url-blocked", "Private addresses are not allowed");
    expectProblem(
      await send(app, "POST", "/materials/url", { headers: jsonHeaders(), body }),
      422,
      "url-blocked",
    );
    service.failure = new MaterialRejected("fetch-failed", "The page could not be fetched");
    expectProblem(
      await send(app, "POST", "/materials/url", { headers: jsonHeaders(), body }),
      502,
      "fetch-failed",
    );
  });

  it("rejects unknown keys and malformed JSON with 400", async () => {
    const service = new FakeMaterials();
    const app = buildApp(service);
    const extra = await send(app, "POST", "/materials/url", {
      headers: jsonHeaders(),
      body: JSON.stringify({ url: "https://example.com", extra: true }),
    });
    expect(extra.status).toBe(400);
    expectProblem(
      await send(app, "POST", "/materials/url", { headers: jsonHeaders(), body: "not json" }),
      400,
      "malformed-json",
    );
    expect(service.imports).toEqual([]);
  });

  it("answers 401 for an anonymous caller before parsing the body", async () => {
    const service = new FakeMaterials();
    const res = await send(buildApp(service), "POST", "/materials/url", {
      user: null,
      headers: jsonHeaders(),
      body: "not json",
    });
    expectProblem(res, 401, "unauthorized");
  });
});

describe("POST /v1/materials/git", () => {
  it("passes the ref through when it is present", async () => {
    const service = new FakeMaterials();
    const res = await send(buildApp(service), "POST", "/materials/git", {
      headers: jsonHeaders(),
      body: JSON.stringify({ url: "https://github.com/example/notes", ref: "main" }),
    });
    expect(res.status).toBe(202);
    expect(service.imports).toEqual([
      {
        kind: "git",
        ownerId: OWNER,
        input: { url: "https://github.com/example/notes", ref: "main" },
      },
    ]);
  });

  it("omits the ref when it is absent", async () => {
    const service = new FakeMaterials();
    await send(buildApp(service), "POST", "/materials/git", {
      headers: jsonHeaders(),
      body: JSON.stringify({ url: "https://github.com/example/notes" }),
    });
    const [call] = service.imports;
    expect(call?.input).toEqual({ url: "https://github.com/example/notes" });
    expect(call?.input).not.toHaveProperty("ref");
  });

  it("rejects a ref that starts with a dash", async () => {
    const service = new FakeMaterials();
    const res = await send(buildApp(service), "POST", "/materials/git", {
      headers: jsonHeaders(),
      body: JSON.stringify({ url: "https://github.com/example/notes", ref: "--upload-pack=evil" }),
    });
    expect(res.status).toBe(400);
    expect(service.imports).toEqual([]);
  });

  it("answers 422 for a disallowed repository and 502 for a failed read", async () => {
    const service = new FakeMaterials();
    const app = buildApp(service);
    const body = JSON.stringify({ url: "file:///etc" });
    service.failure = new MaterialRejected(
      "git-url-not-allowed",
      "Only https repositories are allowed",
    );
    expectProblem(
      await send(app, "POST", "/materials/git", { headers: jsonHeaders(), body }),
      422,
      "git-url-not-allowed",
    );
    service.failure = new MaterialRejected("git-failed", "The repository could not be read");
    expectProblem(
      await send(app, "POST", "/materials/git", { headers: jsonHeaders(), body }),
      502,
      "git-failed",
    );
  });
});
