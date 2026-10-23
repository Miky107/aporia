import { expect, it } from "vitest";
import { draftHash, reviewedVersion } from "./figure-review.js";
import { firstVersion, nextVersion } from "./figure-version.js";
const at = "2026-10-22T12:00:00.000Z";
const version = () =>
  firstVersion({
    figure: 1,
    title: "Relation",
    spec: { primitives: [{ id: "point", x: 1, y: 2 }] },
    display: "inline",
    now: at,
  });
it("identifies normalized JSON regardless of object key order, but includes locale and values", () => {
  expect(draftHash({ a: 1, b: 2 }, "en")).toBe(draftHash({ b: 2, a: 1 }, "en"));
  expect(draftHash({ a: 1 }, "en")).not.toBe(draftHash({ a: 2 }, "en"));
  expect(draftHash({ a: 1 }, "en")).not.toBe(draftHash({ a: 1 }, "es"));
});
it("retains a report on the exact draft and rejects a report for another one", () => {
  const v = version();
  const review = {
    draftHash: draftHash(v.spec, "en"),
    inference: "The two marks align",
    evidence: ["390px dark: alignment and labels readable"],
    limitations: "Touch not checked",
  };
  const reviewed = reviewedVersion(v, "en", review, at);
  expect(reviewed.review).toMatchObject({ ...review, at });
  expect(() => reviewedVersion(v, "es", review, at)).toThrow(/different draft or locale/);
  const patched = nextVersion(reviewed, {
    spec: { primitives: [{ id: "point", x: 2, y: 2 }] },
    title: "Changed",
    now: at,
  });
  expect(patched.review).toBeUndefined();
  const renamed = nextVersion(reviewed, { spec: v.spec, title: "Renamed", now: at });
  expect(renamed.review).toEqual(reviewed.review);
  expect(reviewedVersion(reviewed, "es", undefined, at).review).toBeUndefined();
});
