import { describe, expect, it } from "vitest";
import { z } from "zod";
import { HttpProblem } from "./problem.js";
import { parseWith } from "./validation.js";

const schema = z.object({ id: z.uuid() });

describe("parseWith", () => {
  it("returns the parsed value when it matches", () => {
    const id = "00000000-0000-4000-8000-000000000001";
    expect(parseWith(schema, { id }, "path")).toEqual({ id });
  });

  it("throws a 400 problem with issues for a request mismatch", () => {
    try {
      parseWith(schema, { id: "x" }, "path");
      expect.unreachable("parseWith should throw");
    } catch (error) {
      expect(error).toBeInstanceOf(HttpProblem);
      const problem = error as HttpProblem;
      expect(problem.status).toBe(400);
      expect(problem.issues[0]).toMatchObject({ source: "path", path: "id" });
    }
  });

  it("throws a 500 problem without issues for a response mismatch", () => {
    try {
      parseWith(schema, { id: "x" }, "response");
      expect.unreachable("parseWith should throw");
    } catch (error) {
      const problem = error as HttpProblem;
      expect(problem.status).toBe(500);
      expect(problem.issues).toEqual([]);
    }
  });
});
