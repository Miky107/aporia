import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { MATERIAL_SEARCH_QUERY_MAX } from "../../application/materials/limits.js";
import {
  FakeMaterials,
  OTHER,
  OWNER,
  buildApp,
  expectProblem,
  materialHit,
  send,
} from "./materials.harness.js";

describe("GET /v1/materials", () => {
  it("lists the owner's materials with the default limit of 20", async () => {
    const service = new FakeMaterials();
    const owned = service.seed(OWNER);
    const res = await send(buildApp(service), "GET", "/materials");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [owned] });
    expect(service.lists).toEqual([{ ownerId: OWNER, limit: 20 }]);
  });

  it("passes the bounds 1 and 100 through", async () => {
    const service = new FakeMaterials();
    const app = buildApp(service);
    expect((await send(app, "GET", "/materials?limit=1")).status).toBe(200);
    expect((await send(app, "GET", "/materials?limit=100")).status).toBe(200);
    expect(service.lists.map((call) => call.limit)).toEqual([1, 100]);
  });

  it("rejects limits outside 1 to 100 and non-integers with 400", async () => {
    const service = new FakeMaterials();
    const app = buildApp(service);
    for (const limit of ["0", "101", "abc", "2.5"]) {
      expect((await send(app, "GET", `/materials?limit=${limit}`)).status).toBe(400);
    }
    expect(service.lists).toEqual([]);
  });

  it("never lists another learner's materials", async () => {
    const service = new FakeMaterials();
    service.seed(OTHER);
    const res = await send(buildApp(service), "GET", "/materials");
    expect(res.body).toEqual({ items: [] });
  });

  it("answers 401 for an anonymous caller", async () => {
    const res = await send(buildApp(new FakeMaterials()), "GET", "/materials", { user: null });
    expectProblem(res, 401, "unauthorized");
  });
});

describe("GET /v1/materials/search", () => {
  it("answers the search route for the literal path, not the id route", async () => {
    const service = new FakeMaterials();
    const hit = materialHit();
    service.hits = [hit];
    const res = await send(buildApp(service), "GET", "/materials/search?q=integrals&limit=5");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [hit] });
    expect(service.searches).toEqual([{ ownerId: OWNER, query: "integrals", limit: 5 }]);
  });

  it("defaults the limit to 20 and trims the query", async () => {
    const service = new FakeMaterials();
    await send(buildApp(service), "GET", "/materials/search?q=%20%20integrals%20%20");
    expect(service.searches).toEqual([{ ownerId: OWNER, query: "integrals", limit: 20 }]);
  });

  it("rejects a missing, blank or overlong query with 400, and accepts the maximum length", async () => {
    const service = new FakeMaterials();
    const app = buildApp(service);
    expect((await send(app, "GET", "/materials/search")).status).toBe(400);
    expect((await send(app, "GET", "/materials/search?q=%20%20")).status).toBe(400);
    expect(
      (await send(app, "GET", `/materials/search?q=${"a".repeat(MATERIAL_SEARCH_QUERY_MAX + 1)}`))
        .status,
    ).toBe(400);
    expect(
      (await send(app, "GET", `/materials/search?q=${"a".repeat(MATERIAL_SEARCH_QUERY_MAX)}`))
        .status,
    ).toBe(200);
  });

  it("rejects a limit outside 1 to 100 with 400", async () => {
    const service = new FakeMaterials();
    expect((await send(buildApp(service), "GET", "/materials/search?q=x&limit=101")).status).toBe(
      400,
    );
    expect(service.searches).toEqual([]);
  });

  it("answers 401 for an anonymous caller", async () => {
    const res = await send(buildApp(new FakeMaterials()), "GET", "/materials/search?q=x", {
      user: null,
    });
    expectProblem(res, 401, "unauthorized");
  });
});

describe("GET /v1/materials/{materialId}", () => {
  it("returns the owner's material", async () => {
    const service = new FakeMaterials();
    const owned = service.seed(OWNER, {
      status: "ready",
      chunkCount: 42,
      summary: "Limits and derivatives.",
    });
    const res = await send(buildApp(service), "GET", `/materials/${owned.id}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(owned);
  });

  it("answers 404 for an unknown id", async () => {
    const res = await send(buildApp(new FakeMaterials()), "GET", `/materials/${randomUUID()}`);
    expectProblem(res, 404, "not-found");
  });

  it("answers the same 404 for another learner's material as for an unknown one", async () => {
    const service = new FakeMaterials();
    const foreign = service.seed(OTHER);
    const app = buildApp(service);
    const foreignRes = await send(app, "GET", `/materials/${foreign.id}`);
    const unknownRes = await send(app, "GET", `/materials/${randomUUID()}`);
    expectProblem(foreignRes, 404, "not-found");
    const { type, title, status, detail } = unknownRes.body;
    expect(foreignRes.body).toMatchObject({ type, title, status, detail });
  });

  it("answers 400 for a malformed id", async () => {
    const res = await send(buildApp(new FakeMaterials()), "GET", "/materials/not-a-uuid");
    expect(res.status).toBe(400);
  });
});

describe("DELETE /v1/materials/{materialId}", () => {
  it("deletes the owner's material with 204, then answers 404", async () => {
    const service = new FakeMaterials();
    const owned = service.seed(OWNER);
    const app = buildApp(service);
    const first = await send(app, "DELETE", `/materials/${owned.id}`);
    expect(first.status).toBe(204);
    expect(first.text).toBe("");
    expectProblem(await send(app, "GET", `/materials/${owned.id}`), 404, "not-found");
    expectProblem(await send(app, "DELETE", `/materials/${owned.id}`), 404, "not-found");
  });

  it("answers 404 when deleting another learner's material and keeps it", async () => {
    const service = new FakeMaterials();
    const foreign = service.seed(OTHER);
    const app = buildApp(service);
    expectProblem(await send(app, "DELETE", `/materials/${foreign.id}`), 404, "not-found");
    const stillThere = await send(app, "GET", `/materials/${foreign.id}`, { user: OTHER });
    expect(stillThere.status).toBe(200);
  });

  it("answers 401 for an anonymous caller", async () => {
    const service = new FakeMaterials();
    const owned = service.seed(OWNER);
    const app = buildApp(service);
    expectProblem(
      await send(app, "GET", `/materials/${owned.id}`, { user: null }),
      401,
      "unauthorized",
    );
    expectProblem(
      await send(app, "DELETE", `/materials/${owned.id}`, { user: null }),
      401,
      "unauthorized",
    );
  });
});
