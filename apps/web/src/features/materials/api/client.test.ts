import { describe, expect, it } from "vitest";

import { jsonResponse } from "../../../test/fakes";
import { API_BASE_PATH, ApiError } from "../../session/api/http";
import type { FetchLike } from "../../session/api/http";
import {
  deleteMaterial,
  getMaterial,
  importMaterialGit,
  importMaterialUrl,
  listMaterials,
  searchMaterials,
  uploadMaterial,
} from "./client";
import type { MaterialHit, MaterialView } from "./types";

const MATERIAL_ID = "0190c1d2-3e4f-7a5b-8c6d-7e8f9a0b1c2d";

const MATERIAL: MaterialView = {
  id: MATERIAL_ID,
  title: "Calculus notes",
  kind: "pdf",
  origin: "upload",
  originUrl: null,
  mime: "application/pdf",
  sizeBytes: 2048,
  status: "queued",
  failureCode: null,
  chunkCount: 0,
  summary: null,
  outline: [],
  createdAt: "2026-10-20T10:00:00.000Z",
};

const HIT: MaterialHit = {
  materialId: MATERIAL_ID,
  chunkId: "chunk-1",
  title: "Calculus notes",
  sectionPath: ["Integrals"],
  page: 3,
  content: "The area under the curve approximates the integral.",
  score: 0.87,
};

interface SentCall {
  readonly url: string;
  readonly init: RequestInit;
}

/** Records the URL and init of each call and answers with a fresh response from `respond`. */
function stubFetch(respond: () => Response): { fetchImpl: FetchLike; sent: SentCall[] } {
  const sent: SentCall[] = [];
  const fetchImpl: FetchLike = (url, init) => {
    sent.push({ url, init: init ?? {} });
    return Promise.resolve(respond());
  };
  return { fetchImpl, sent };
}

function respondWith(status: number, body: unknown): () => Response {
  return () => jsonResponse(status, body);
}

/** A failure answered with an RFC 9457 problem whose type carries `code`. */
function problem(status: number, code: string): () => Response {
  const body = { type: `https://aporia.dev/problems/${code}`, title: code, status };
  return () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/problem+json" },
    });
}

function jsonBodyOf(call: SentCall | undefined): unknown {
  if (call === undefined || typeof call.init.body !== "string") {
    throw new Error("expected a JSON request body");
  }
  return JSON.parse(call.init.body) as unknown;
}

function headerOf(call: SentCall | undefined, name: string): string | null {
  return new Headers(call?.init.headers).get(name);
}

describe("uploadMaterial", () => {
  it("posts the raw file to /materials with its MIME type, encoded filename and session credentials", async () => {
    const file = new File(["%PDF-1.7"], "Notas de clase.pdf", { type: "application/pdf" });
    const { fetchImpl, sent } = stubFetch(respondWith(202, MATERIAL));
    await uploadMaterial(file, { fetchImpl });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.url).toBe(`${API_BASE_PATH}/materials`);
    expect(sent[0]?.init.method).toBe("POST");
    expect(sent[0]?.init.body).toBe(file);
    expect(sent[0]?.init.credentials).toBe("include");
    expect(headerOf(sent[0], "content-type")).toBe("application/pdf");
    expect(headerOf(sent[0], "x-filename")).toBe("Notas%20de%20clase.pdf");
  });

  it("percent-encodes non-ASCII filenames so the header value stays ASCII", async () => {
    const file = new File(["# Notas"], "Introducción ñ.md", { type: "text/markdown" });
    const { fetchImpl, sent } = stubFetch(respondWith(202, MATERIAL));
    await uploadMaterial(file, { fetchImpl });
    expect(headerOf(sent[0], "x-filename")).toBe("Introducci%C3%B3n%20%C3%B1.md");
  });

  it("falls back to application/octet-stream when the file has no MIME type", async () => {
    const file = new File(["bytes"], "data.bin");
    const { fetchImpl, sent } = stubFetch(respondWith(202, MATERIAL));
    await uploadMaterial(file, { fetchImpl });
    expect(headerOf(sent[0], "content-type")).toBe("application/octet-stream");
  });

  it("passes the abort signal through to fetch", async () => {
    const controller = new AbortController();
    const file = new File(["x"], "a.txt", { type: "text/plain" });
    const { fetchImpl, sent } = stubFetch(respondWith(202, MATERIAL));
    await uploadMaterial(file, { fetchImpl, signal: controller.signal });
    expect(sent[0]?.init.signal).toBe(controller.signal);
  });
});

describe("uploadMaterial responses", () => {
  it("returns created true for a new material answered with 202", async () => {
    const file = new File(["x"], "a.txt", { type: "text/plain" });
    const { fetchImpl } = stubFetch(respondWith(202, MATERIAL));
    await expect(uploadMaterial(file, { fetchImpl })).resolves.toEqual({
      created: true,
      material: MATERIAL,
    });
  });

  it("returns created false with the existing material for identical content answered with 200", async () => {
    const file = new File(["x"], "a.txt", { type: "text/plain" });
    const { fetchImpl } = stubFetch(respondWith(200, MATERIAL));
    await expect(uploadMaterial(file, { fetchImpl })).resolves.toEqual({
      created: false,
      material: MATERIAL,
    });
  });

  it("throws ApiError carrying the status and the problem code", async () => {
    const file = new File(["x"], "a.txt", { type: "text/plain" });
    const { fetchImpl } = stubFetch(problem(413, "material-too-large"));
    const attempt = uploadMaterial(file, { fetchImpl });
    await expect(attempt).rejects.toBeInstanceOf(ApiError);
    await expect(attempt).rejects.toMatchObject({ status: 413, code: "material-too-large" });
  });

  it("reports a null code when the failure body is not a problem", async () => {
    const file = new File(["x"], "a.txt", { type: "text/plain" });
    const { fetchImpl } = stubFetch(() => new Response("gateway down", { status: 502 }));
    await expect(uploadMaterial(file, { fetchImpl })).rejects.toMatchObject({
      status: 502,
      code: null,
    });
  });
});

describe("importMaterialUrl", () => {
  it("posts the URL as JSON to /materials/url", async () => {
    const { fetchImpl, sent } = stubFetch(respondWith(202, MATERIAL));
    await importMaterialUrl("https://example.org/chapter-3", fetchImpl);
    expect(sent[0]?.url).toBe(`${API_BASE_PATH}/materials/url`);
    expect(sent[0]?.init.method).toBe("POST");
    expect(sent[0]?.init.credentials).toBe("include");
    expect(headerOf(sent[0], "content-type")).toBe("application/json");
    expect(jsonBodyOf(sent[0])).toEqual({ url: "https://example.org/chapter-3" });
  });

  it("returns created true for 202 and created false with the existing material for 200", async () => {
    const created = stubFetch(respondWith(202, MATERIAL));
    await expect(importMaterialUrl("https://example.org/a", created.fetchImpl)).resolves.toEqual({
      created: true,
      material: MATERIAL,
    });
    const existing = stubFetch(respondWith(200, MATERIAL));
    await expect(importMaterialUrl("https://example.org/a", existing.fetchImpl)).resolves.toEqual({
      created: false,
      material: MATERIAL,
    });
  });

  it("throws ApiError carrying the status and the problem code", async () => {
    const { fetchImpl } = stubFetch(problem(422, "invalid-url"));
    await expect(importMaterialUrl("ftp://nope", fetchImpl)).rejects.toMatchObject({
      status: 422,
      code: "invalid-url",
    });
  });
});

describe("importMaterialGit", () => {
  it("posts the URL to /materials/git without a ref when none is given", async () => {
    const { fetchImpl, sent } = stubFetch(respondWith(202, MATERIAL));
    await importMaterialGit({ url: "https://git.example.org/course.git" }, fetchImpl);
    expect(sent[0]?.url).toBe(`${API_BASE_PATH}/materials/git`);
    expect(sent[0]?.init.method).toBe("POST");
    expect(jsonBodyOf(sent[0])).toEqual({ url: "https://git.example.org/course.git" });
    expect(jsonBodyOf(sent[0])).not.toHaveProperty("ref");
  });

  it("sends the ref when one is given", async () => {
    const { fetchImpl, sent } = stubFetch(respondWith(202, MATERIAL));
    await importMaterialGit({ url: "https://git.example.org/course.git", ref: "v2.1" }, fetchImpl);
    expect(jsonBodyOf(sent[0])).toEqual({ url: "https://git.example.org/course.git", ref: "v2.1" });
  });

  it("returns created true for 202 and created false with the existing material for 200", async () => {
    const created = stubFetch(respondWith(202, MATERIAL));
    await expect(
      importMaterialGit({ url: "https://git.example.org/c.git" }, created.fetchImpl),
    ).resolves.toEqual({
      created: true,
      material: MATERIAL,
    });
    const existing = stubFetch(respondWith(200, MATERIAL));
    await expect(
      importMaterialGit({ url: "https://git.example.org/c.git" }, existing.fetchImpl),
    ).resolves.toEqual({
      created: false,
      material: MATERIAL,
    });
  });

  it("throws ApiError carrying the status and the problem code", async () => {
    const { fetchImpl } = stubFetch(problem(422, "ref-not-found"));
    await expect(
      importMaterialGit({ url: "https://git.example.org/c.git", ref: "nope" }, fetchImpl),
    ).rejects.toMatchObject({
      status: 422,
      code: "ref-not-found",
    });
  });
});

describe("listMaterials", () => {
  it("gets /materials with no query string when no limit is given", async () => {
    const { fetchImpl, sent } = stubFetch(respondWith(200, { items: [MATERIAL] }));
    const materials = await listMaterials(undefined, fetchImpl);
    expect(materials).toEqual([MATERIAL]);
    expect(sent[0]?.url).toBe(`${API_BASE_PATH}/materials`);
    expect(sent[0]?.init.method).toBe("GET");
    expect(sent[0]?.init.credentials).toBe("include");
  });

  it("adds the limit to the query string", async () => {
    const { fetchImpl, sent } = stubFetch(respondWith(200, { items: [] }));
    await listMaterials(20, fetchImpl);
    expect(sent[0]?.url).toBe(`${API_BASE_PATH}/materials?limit=20`);
  });

  it("throws ApiError carrying the status for an unauthenticated caller", async () => {
    const { fetchImpl } = stubFetch(() => new Response(null, { status: 401 }));
    await expect(listMaterials(undefined, fetchImpl)).rejects.toMatchObject({
      status: 401,
      code: null,
    });
  });
});

describe("getMaterial", () => {
  it("gets one material with the id encoded in the path", async () => {
    const { fetchImpl, sent } = stubFetch(respondWith(200, MATERIAL));
    const material = await getMaterial("a/b", fetchImpl);
    expect(material).toEqual(MATERIAL);
    expect(sent[0]?.url).toBe(`${API_BASE_PATH}/materials/a%2Fb`);
    expect(sent[0]?.init.method).toBe("GET");
  });

  it("throws ApiError carrying the status and the problem code for an unknown id", async () => {
    const { fetchImpl } = stubFetch(problem(404, "material-not-found"));
    await expect(getMaterial(MATERIAL_ID, fetchImpl)).rejects.toMatchObject({
      status: 404,
      code: "material-not-found",
    });
  });
});

describe("deleteMaterial", () => {
  it("sends DELETE for the material and resolves on 204", async () => {
    const { fetchImpl, sent } = stubFetch(() => new Response(null, { status: 204 }));
    await expect(deleteMaterial(MATERIAL_ID, fetchImpl)).resolves.toBeUndefined();
    expect(sent[0]?.url).toBe(`${API_BASE_PATH}/materials/${MATERIAL_ID}`);
    expect(sent[0]?.init.method).toBe("DELETE");
    expect(sent[0]?.init.credentials).toBe("include");
  });

  it("throws ApiError carrying the status and the problem code for an unknown id", async () => {
    const { fetchImpl } = stubFetch(problem(404, "material-not-found"));
    await expect(deleteMaterial(MATERIAL_ID, fetchImpl)).rejects.toMatchObject({
      status: 404,
      code: "material-not-found",
    });
  });
});

describe("searchMaterials", () => {
  it("searches /materials/search with the encoded query and the limit", async () => {
    const { fetchImpl, sent } = stubFetch(respondWith(200, { items: [HIT] }));
    const hits = await searchMaterials("a+b & c", 5, fetchImpl);
    expect(hits).toEqual([HIT]);
    expect(sent[0]?.url).toBe(`${API_BASE_PATH}/materials/search?q=a%2Bb+%26+c&limit=5`);
    expect(sent[0]?.init.method).toBe("GET");
  });

  it("omits the limit when none is given", async () => {
    const { fetchImpl, sent } = stubFetch(respondWith(200, { items: [] }));
    await searchMaterials("curva", undefined, fetchImpl);
    expect(sent[0]?.url).toBe(`${API_BASE_PATH}/materials/search?q=curva`);
  });

  it("throws ApiError carrying the status and the problem code for a rejected query", async () => {
    const { fetchImpl } = stubFetch(problem(400, "invalid-query"));
    await expect(searchMaterials("", undefined, fetchImpl)).rejects.toMatchObject({
      status: 400,
      code: "invalid-query",
    });
  });
});
