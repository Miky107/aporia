import { describe, expect, it } from "vitest";
import { createClient } from "./client";

// postgres.js connects lazily, so these checks need no running database.
describe("createClient", () => {
  it("exposes a drizzle database and the raw postgres handle", async () => {
    const client = createClient("postgres://user:pw@127.0.0.1:1/aporia", { maxConnections: 1 });
    expect(client.db).toBeDefined();
    expect(client.sql).toBeDefined();
    await expect(client.close()).resolves.toBeUndefined();
  });
});
