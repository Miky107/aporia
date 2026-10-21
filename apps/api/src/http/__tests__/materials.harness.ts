import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { expect } from "vitest";
import { silentLogger } from "../../adapters/logging/silent-logger.js";
import type { MaterialRejected } from "../../application/materials/errors.js";
import type { Principal } from "../../ports/auth.js";
import type {
  MaterialAccepted,
  MaterialHit,
  MaterialsService,
  MaterialUpload,
  MaterialView,
} from "../../ports/materials.js";
import type { AppEnv } from "../env.js";
import { registerErrorHandling } from "../middleware/errors.js";
import { API_BASE_PATH, toHonoPath } from "../route.js";
import { materialRoutes } from "../routes/materials.js";

export const OWNER = "learner-1";
export const OTHER = "learner-2";
export const PDF = "application/pdf";
export const PDF_BYTES = "%PDF-1.4 integrals";

export interface SendOptions {
  /** The signed-in learner. `null` sends no principal. Defaults to the owner. */
  readonly user?: string | null;
  /** Presents a read-only personal access token instead of a browser session. */
  readonly readOnly?: boolean;
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: string;
}

export interface Result {
  readonly status: number;
  readonly headers: Headers;
  readonly text: string;
  readonly body: Record<string, unknown>;
}

export function materialView(overrides: Partial<MaterialView> = {}): MaterialView {
  return {
    id: randomUUID(),
    title: "Calculus notes, week 3",
    kind: "pdf",
    origin: "upload",
    originUrl: null,
    mime: PDF,
    sizeBytes: 482_113,
    status: "queued",
    failureCode: null,
    chunkCount: 0,
    summary: null,
    outline: [],
    createdAt: "2026-10-19T14:00:00.000Z",
    ...overrides,
  };
}

export function materialHit(overrides: Partial<MaterialHit> = {}): MaterialHit {
  return {
    materialId: randomUUID(),
    chunkId: randomUUID(),
    title: "Calculus notes, week 3",
    sectionPath: ["Limits", "Epsilon-delta"],
    page: 2,
    content: "For every epsilon there is a delta.",
    score: 0.0327,
    ...overrides,
  };
}

export function principalFor(userId: string, readOnly: boolean): Principal {
  if (readOnly) {
    return {
      userId,
      tenantId: "tenant-1",
      credential: "personal-token",
      credentialId: "t-1",
      scopes: ["read"],
    };
  }
  return { userId, tenantId: "tenant-1", credential: "session", credentialId: "s-1", scopes: [] };
}

/** In-memory service. Records every call so tests can assert what the routes passed through. */
export class FakeMaterials implements MaterialsService {
  readonly uploads: {
    readonly ownerId: string;
    readonly filename: string | undefined;
    readonly contentType: string | undefined;
    readonly bytes: number;
  }[] = [];
  readonly imports: {
    readonly kind: "url" | "git";
    readonly ownerId: string;
    readonly input: unknown;
  }[] = [];
  readonly lists: { readonly ownerId: string; readonly limit: number }[] = [];
  readonly searches: {
    readonly ownerId: string;
    readonly query: string;
    readonly limit: number;
  }[] = [];
  hits: readonly MaterialHit[] = [];
  /** When set, the next write call throws this refusal. */
  failure: MaterialRejected | undefined;
  /** When true, the next write answers with the owner's existing material. */
  duplicate = false;
  private readonly records: { readonly ownerId: string; readonly view: MaterialView }[] = [];

  seed(ownerId: string, overrides: Partial<MaterialView> = {}): MaterialView {
    const view = materialView(overrides);
    this.records.push({ ownerId, view });
    return view;
  }

  async upload(ownerId: string, upload: MaterialUpload): Promise<MaterialAccepted> {
    let bytes = 0;
    for await (const chunk of upload.body) bytes += chunk.byteLength;
    this.uploads.push({
      ownerId,
      filename: upload.filename,
      contentType: upload.contentType,
      bytes,
    });
    this.refuse();
    return this.accepted(ownerId, upload.filename ?? "Untitled");
  }

  importUrl(ownerId: string, url: string): Promise<MaterialAccepted> {
    this.imports.push({ kind: "url", ownerId, input: url });
    this.refuse();
    return Promise.resolve(this.accepted(ownerId, "Web page"));
  }

  importGit(
    ownerId: string,
    input: { readonly url: string; readonly ref?: string },
  ): Promise<MaterialAccepted> {
    this.imports.push({ kind: "git", ownerId, input });
    this.refuse();
    return Promise.resolve(this.accepted(ownerId, "Repository"));
  }

  list(ownerId: string, limit: number): Promise<readonly MaterialView[]> {
    this.lists.push({ ownerId, limit });
    return Promise.resolve(this.owned(ownerId).slice(0, limit));
  }

  get(ownerId: string, materialId: string): Promise<MaterialView | undefined> {
    return Promise.resolve(this.owned(ownerId).find((view) => view.id === materialId));
  }

  remove(ownerId: string, materialId: string): Promise<boolean> {
    const index = this.records.findIndex(
      (record) => record.ownerId === ownerId && record.view.id === materialId,
    );
    if (index === -1) return Promise.resolve(false);
    this.records.splice(index, 1);
    return Promise.resolve(true);
  }

  search(ownerId: string, query: string, limit: number): Promise<readonly MaterialHit[]> {
    this.searches.push({ ownerId, query, limit });
    return Promise.resolve(this.hits);
  }

  private owned(ownerId: string): MaterialView[] {
    return this.records.filter((record) => record.ownerId === ownerId).map((record) => record.view);
  }

  private accepted(ownerId: string, title: string): MaterialAccepted {
    if (this.duplicate) return { created: false, material: this.seed(ownerId, { title }) };
    const material = this.seed(ownerId, { title });
    return { created: true, material };
  }

  private refuse(): void {
    const failure = this.failure;
    this.failure = undefined;
    if (failure !== undefined) throw failure;
  }
}

export function buildApp(service: MaterialsService): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  app.use("*", async (c, next) => {
    const user = c.req.header("x-test-user");
    if (user !== undefined)
      c.set("principal", principalFor(user, c.req.header("x-test-read-only") === "1"));
    await next();
  });
  for (const entry of materialRoutes({ materials: service })) {
    app.on(entry.method.toUpperCase(), toHonoPath(`${API_BASE_PATH}${entry.path}`), entry.handle);
  }
  registerErrorHandling(app, silentLogger);
  return app;
}

export async function send(
  app: Hono<AppEnv>,
  method: string,
  path: string,
  options: SendOptions = {},
): Promise<Result> {
  const headers: Record<string, string> = { ...options.headers };
  const user = options.user === undefined ? OWNER : options.user;
  if (user !== null) headers["x-test-user"] = user;
  if (options.readOnly === true) headers["x-test-read-only"] = "1";
  const response = await app.request(`${API_BASE_PATH}${path}`, {
    method,
    headers,
    ...(options.body === undefined ? {} : { body: options.body }),
  });
  const text = await response.text();
  return {
    status: response.status,
    headers: response.headers,
    text,
    body: text === "" ? {} : (JSON.parse(text) as Record<string, unknown>),
  };
}

export function jsonHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return { "content-type": "application/json", ...extra };
}

export function expectProblem(result: Result, status: number, code: string): void {
  expect(result.status).toBe(status);
  expect(result.body).toMatchObject({ type: `https://aporia.dev/problems/${code}`, status });
}
