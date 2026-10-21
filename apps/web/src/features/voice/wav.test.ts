import { describe, expect, it } from "vitest";
import { encodeWav16, resampleLinear, toWav16k } from "./wav";

function ascii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(start, start + length));
}

function viewOf(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

describe("encodeWav16", () => {
  it("writes a 44-byte RIFF header describing 16-bit mono PCM", () => {
    const bytes = encodeWav16(new Float32Array([0, 0.5, -0.5, 0]), 16_000);
    const view = viewOf(bytes);
    expect(bytes.byteLength).toBe(44 + 8);
    expect(ascii(bytes, 0, 4)).toBe("RIFF");
    expect(view.getUint32(4, true)).toBe(36 + 8);
    expect(ascii(bytes, 8, 4)).toBe("WAVE");
    expect(ascii(bytes, 12, 4)).toBe("fmt ");
    expect(view.getUint32(16, true)).toBe(16);
    expect(view.getUint16(20, true)).toBe(1);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(16_000);
    expect(view.getUint32(28, true)).toBe(32_000);
    expect(view.getUint16(32, true)).toBe(2);
    expect(view.getUint16(34, true)).toBe(16);
    expect(ascii(bytes, 36, 4)).toBe("data");
    expect(view.getUint32(40, true)).toBe(8);
  });

  it("writes full-scale PCM16 values", () => {
    const view = viewOf(encodeWav16(new Float32Array([0.5, -0.5]), 16_000));
    expect(view.getInt16(44, true)).toBe(16_384);
    expect(view.getInt16(46, true)).toBe(-16_384);
  });

  it("clamps samples outside [-1, 1]", () => {
    const view = viewOf(encodeWav16(new Float32Array([2, -2, 0]), 16_000));
    expect(view.getInt16(44, true)).toBe(32_767);
    expect(view.getInt16(46, true)).toBe(-32_768);
    expect(view.getInt16(48, true)).toBe(0);
  });
});

describe("resampleLinear", () => {
  it("maps one second at 48 kHz to one second at 16 kHz", () => {
    expect(resampleLinear(new Float32Array(48_000), 48_000, 16_000)).toHaveLength(16_000);
  });

  it("keeps a constant signal constant", () => {
    const out = resampleLinear(new Float32Array(1_000).fill(0.25), 48_000, 16_000);
    expect([...out].every((value) => Math.abs(value - 0.25) < 1e-6)).toBe(true);
  });

  it("interpolates between neighbouring samples and holds the last one", () => {
    expect(Array.from(resampleLinear(new Float32Array([0, 1]), 8_000, 16_000))).toEqual([
      0, 0.5, 1, 1,
    ]);
  });

  it("returns a copy unchanged when the rates match", () => {
    expect(Array.from(resampleLinear(new Float32Array([0.5, -0.25]), 16_000, 16_000))).toEqual([
      0.5, -0.25,
    ]);
  });

  it("returns an empty signal for empty input", () => {
    expect(resampleLinear(new Float32Array(0), 48_000, 16_000)).toHaveLength(0);
  });
});

describe("toWav16k", () => {
  it("produces a 16 kHz mono WAV whose data length follows the resampled length", () => {
    const bytes = toWav16k(new Float32Array(48_000), 48_000);
    expect(bytes.byteLength).toBe(44 + 2 * 16_000);
    expect(viewOf(bytes).getUint32(24, true)).toBe(16_000);
  });
});
