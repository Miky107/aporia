import { describe, expect, it } from "vitest";

import { isNewerThan, withResumeCursor } from "./cursor";

describe("withResumeCursor", () => {
  it("returns the url unchanged before any event was seen", () => {
    expect(withResumeCursor("/api/v1/sessions/s/events", null)).toBe("/api/v1/sessions/s/events");
  });

  it("adds the last seq as a query parameter to a relative url", () => {
    expect(withResumeCursor("/api/v1/sessions/s/events", 4)).toBe(
      "/api/v1/sessions/s/events?lastEventId=4",
    );
  });

  it("keeps existing query parameters", () => {
    expect(withResumeCursor("/x?token=a", 4)).toBe("/x?token=a&lastEventId=4");
  });

  it("keeps an absolute url absolute", () => {
    expect(withResumeCursor("http://localhost:8787/v1/sessions/s/events", 7)).toBe(
      "http://localhost:8787/v1/sessions/s/events?lastEventId=7",
    );
  });
});

describe("isNewerThan", () => {
  it("accepts any seq when nothing was seen yet", () => {
    expect(isNewerThan(null, 0)).toBe(true);
  });

  it("accepts only seqs above the last seen one", () => {
    expect(isNewerThan(4, 5)).toBe(true);
    expect(isNewerThan(4, 4)).toBe(false);
    expect(isNewerThan(4, 3)).toBe(false);
  });
});
