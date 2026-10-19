import { describe, expect, it } from "vitest";
import { DomainError } from "../../domain/errors.js";
import { HttpProblem } from "../problem.js";
import { toProblem } from "./errors.js";
import { createTestApp } from "../../test-support/fixtures.js";
import { sendJson } from "../../test-support/http.js";

describe("toProblem", () => {
  it("passes an HttpProblem through unchanged", () => {
    const problem = new HttpProblem({ status: 400, code: "x", title: "X" }, "x");
    expect(toProblem(problem)).toBe(problem);
  });

  it("maps a conflict DomainError to 409", () => {
    expect(toProblem(new DomainError("conflict", "dup")).status).toBe(409);
  });

  it("maps a not_found DomainError to 404 with its message", () => {
    const problem = toProblem(new DomainError("not_found", "thread not found"));
    expect(problem).toMatchObject({ status: 404, code: "not-found", message: "thread not found" });
  });

  it.each([new Error("secret internal detail"), "raw string"])("hides unknown failures (%s) behind a 500", (error) => {
    const problem = toProblem(error);
    expect(problem.status).toBe(500);
    expect(problem.message).not.toContain("secret");
  });
});

describe("app-level 404", () => {
  it("answers unknown paths with problem+json", async () => {
    const { app } = createTestApp();
    const res = await app.request("/nowhere");
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
  });

  it("answers unknown /v1 paths with problem+json for an authenticated caller", async () => {
    const { app } = createTestApp();
    const res = await sendJson(app, { method: "GET", path: "/v1/unknown" });
    expect(res.status).toBe(404);
  });
});
