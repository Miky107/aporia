import { beforeEach, describe, expect, it } from "vitest";

import { readErasure, readExportId, writeErasure, writeExportId } from "./privacyStorage";
import { useMemoryStorage } from "./testStorage";

describe("privacyStorage", () => {
  beforeEach(() => {
    useMemoryStorage();
  });

  it("remembers and forgets the export in flight", () => {
    writeExportId("abc");
    expect(readExportId()).toBe("abc");
    writeExportId(null);
    expect(readExportId()).toBeNull();
  });

  it("remembers a pending erasure with its grace date", () => {
    writeErasure({ id: "e1", graceUntil: "2026-11-19T10:00:00Z" });
    expect(readErasure()).toEqual({ id: "e1", graceUntil: "2026-11-19T10:00:00Z" });
  });

  it("ignores a malformed stored erasure", () => {
    localStorage.setItem("aporia.privacy.erasure", "{not json");
    expect(readErasure()).toBeNull();
    localStorage.setItem("aporia.privacy.erasure", JSON.stringify({ id: 3 }));
    expect(readErasure()).toBeNull();
  });
});
