import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { canonicalize, hashOf, sha256Hex } from "./hash.js";

const shuffleKeys = (o: Record<string, unknown>, seed: number): Record<string, unknown> => {
  const keys = Object.keys(o);
  const rot = keys.length === 0 ? 0 : seed % keys.length;
  return Object.fromEntries([...keys.slice(rot), ...keys.slice(0, rot)].map((k) => [k, o[k]]));
};

describe("canonicalize", () => {
  it("sorts keys, drops whitespace and undefined members", () => {
    expect(canonicalize({ b: 1, a: [true, null, "x"], c: undefined })).toBe('{"a":[true,null,"x"],"b":1}');
  });

  it("sorts nested objects", () => {
    expect(canonicalize({ z: { y: 1, x: 2 }, a: {} })).toBe('{"a":{},"z":{"x":2,"y":1}}');
  });

  it("renders undefined as null at the root and inside arrays", () => {
    expect(canonicalize(undefined)).toBe("null");
    expect(canonicalize([undefined, 1])).toBe("[null,1]");
  });

  it("escapes strings like JSON", () => {
    expect(canonicalize({ 'k"': 'v\n"' })).toBe('{"k\\"":"v\\n\\""}');
  });

  it("is insensitive to key order (property)", () => {
    fc.assert(
      fc.property(fc.dictionary(fc.string({ maxLength: 5 }), fc.jsonValue(), { maxKeys: 6 }), fc.nat(10), (obj, seed) => {
        expect(canonicalize(shuffleKeys(obj, seed))).toBe(canonicalize(obj));
        expect(hashOf(shuffleKeys(obj, seed))).toBe(hashOf(obj));
      }),
    );
  });

  it("round-trips: canonical text parses back to an equal value (property)", () => {
    fc.assert(
      fc.property(fc.jsonValue(), (v) => {
        const text = canonicalize(v);
        expect(canonicalize(JSON.parse(text))).toBe(text);
        expect(JSON.parse(text)).toEqual(JSON.parse(JSON.stringify(v)));
      }),
    );
  });

  it("distinguishes different values", () => {
    expect(hashOf({ a: 1 })).not.toBe(hashOf({ a: 2 }));
    expect(hashOf([1, 2])).not.toBe(hashOf([2, 1]));
    expect(hashOf("1")).not.toBe(hashOf(1));
  });
});

describe("sha256Hex", () => {
  it("matches known vectors", () => {
    expect(sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("hashOf is sha256 of the canonical form and is stable", () => {
    expect(hashOf({ b: 1, a: 2 })).toBe(sha256Hex('{"a":2,"b":1}'));
    expect(hashOf({ a: 2, b: 1 })).toBe("d3626ac30a87e6f7a6428233b3c68299976865fa5508e4267c5415c76af7a772");
  });
});
