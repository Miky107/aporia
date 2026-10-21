import { loadAllRenderers } from "@aporia/scene-runtime";
import { beforeAll, describe, expect, it } from "vitest";
import { catalogExcerpt } from "./catalog.js";

const typesIn = (excerpt: string): string[] =>
  excerpt
    .split("\n")
    .filter((line) => line.startsWith("{"))
    .map((line) => String((JSON.parse(line) as { type: unknown }).type));

beforeAll(loadAllRenderers);

describe("catalogExcerpt", () => {
  it("is empty without an interaction kind", () => {
    expect(catalogExcerpt(undefined, "device")).toBe("");
  });

  it("drops value charts when the representation is a device, keeping its structures", () => {
    const all = typesIn(catalogExcerpt("slider"));
    const device = typesIn(catalogExcerpt("slider", "device"));
    expect(all).toContain("curve");
    expect(device).toContain("assembly");
    expect(device).not.toContain("curve");
    expect(device).not.toContain("area");
  });

  it("keeps everything for a representation the catalog does not filter", () => {
    expect(typesIn(catalogExcerpt("slider", "worked_example"))).toEqual(
      typesIn(catalogExcerpt("slider")),
    );
  });

  it("shows the contract example where nested fields matter, so pieces carry their geometry", () => {
    const line =
      catalogExcerpt("slider", "device")
        .split("\n")
        .find((l) => l.includes('"type":"assembly"')) ?? "";
    expect(line).toContain('"points"');
    expect(line).toContain('"joints"');
  });
});
