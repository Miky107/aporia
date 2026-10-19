import { describe, expect, it } from "vitest";
import { DomainError } from "../../domain/errors.js";
import { createDbPlaceholderPorts } from "./placeholder.js";

describe("createDbPlaceholderPorts", () => {
  it("rejects every call with not_implemented", async () => {
    const ports = createDbPlaceholderPorts();
    const failure = await ports.threads.findById("x").catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(DomainError);
    expect((failure as DomainError).kind).toBe("not_implemented");
  });
});
