import { describe, expect, it } from "vitest";
import { ContractError } from "./types.js";
import { deriveOperationId, readOperations, withOperationIds } from "./openapi.js";

const doc = {
  paths: {
    "/a/{aId}/b": { post: { responses: { "202": {} , "409": {} } }, get: { operationId: "custom", tags: ["t"], summary: "S", responses: { "200": {} } } },
  },
};

describe("openapi helpers", () => {
  it("derives ids from method and path", () => {
    expect(deriveOperationId("post", "/threads/{threadId}/sessions")).toBe("postThreadsByThreadIdSessions");
    expect(deriveOperationId("get", "/me/export-all")).toBe("getMeExportAll");
  });

  it("lists operations sorted, preferring explicit operationId", () => {
    const ops = readOperations(doc);
    expect(ops.map((o) => o.id)).toEqual(["custom", "postAByAIdB"]);
    expect(ops[1]?.successStatus).toBe(202);
    expect(ops[0]).toMatchObject({ tags: ["t"], summary: "S" });
  });

  it("fills operationIds into a copy", () => {
    const filled = withOperationIds(doc) as typeof doc;
    expect(filled.paths["/a/{aId}/b"].post).toHaveProperty("operationId", "postAByAIdB");
    expect(doc.paths["/a/{aId}/b"].post).not.toHaveProperty("operationId");
  });

  it("rejects duplicate ids and operations without a 2xx", () => {
    const dup = { paths: { "/x": { get: { operationId: "d", responses: { "200": {} } }, post: { operationId: "d", responses: { "200": {} } } } } };
    expect(() => readOperations(dup)).toThrow(/Duplicate/);
    expect(() => readOperations({ paths: { "/x": { get: { responses: { "404": {} } } } } })).toThrow(ContractError);
  });
});
