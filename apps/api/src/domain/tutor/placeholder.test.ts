import { describe, expect, it } from "vitest";
import { placeholderTutorChunks } from "./placeholder.js";

describe("placeholderTutorChunks", () => {
  const chunks = placeholderTutorChunks("m1", 1, "x^2");

  it("names the figure in the joined text", () => {
    expect(chunks.map((chunk) => chunk.text).join("")).toBe("Mira la Fig. 1: aquí tienes la curva de f(x) = x^2.");
  });

  it("references the moment only on the chunk that names the figure", () => {
    expect(chunks.map((chunk) => chunk.momentRef)).toEqual([undefined, "m1", undefined]);
  });
});
