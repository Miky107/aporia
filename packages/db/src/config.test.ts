import { describe, expect, it } from "vitest";
import { DATABASE_URL_ENV, readDatabaseUrl } from "./config";

describe("readDatabaseUrl", () => {
  it("returns the connection string from the environment", () => {
    const url = "postgres://user:pw@localhost:5432/aporia";
    expect(readDatabaseUrl({ [DATABASE_URL_ENV]: url })).toBe(url);
  });

  it("fails fast when the variable is missing", () => {
    expect(() => readDatabaseUrl({})).toThrow(/DATABASE_URL is not set/);
  });

  it("fails fast when the variable is blank", () => {
    expect(() => readDatabaseUrl({ [DATABASE_URL_ENV]: "   " })).toThrow(/DATABASE_URL is not set/);
  });
});
