// WAV encoding for captured speech (SPEC-16). The server STT takes 16 kHz mono PCM16.
import type { AudioBytes } from "./ports";

export const WAV_SAMPLE_RATE = 16_000;

const HEADER_BYTES = 44;
const BYTES_PER_SAMPLE = 2;
const PCM_FORMAT = 1;
const MONO = 1;
const BITS_PER_SAMPLE = 16;

/** Linear-interpolation resampler. Adequate for speech recognition input; not for music. */
export function resampleLinear(
  samples: Float32Array,
  fromRate: number,
  toRate: number,
): Float32Array {
  if (fromRate === toRate) {
    return samples.slice();
  }
  const length = Math.floor((samples.length * toRate) / fromRate);
  const out = new Float32Array(length);
  const step = fromRate / toRate;
  for (let i = 0; i < length; i += 1) {
    const position = i * step;
    const index = Math.floor(position);
    const next = Math.min(index + 1, samples.length - 1);
    const a = samples[index] ?? 0;
    const b = samples[next] ?? 0;
    out[i] = a + (b - a) * (position - index);
  }
  return out;
}

function toPcm16(sample: number): number {
  const clamped = Math.max(-1, Math.min(1, sample));
  return Math.round(clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff);
}

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

/** Encodes float samples in [-1, 1] as a canonical 44-byte-header WAV file (PCM16, mono). */
export function encodeWav16(samples: Float32Array, sampleRate: number): AudioBytes {
  const dataBytes = samples.length * BYTES_PER_SAMPLE;
  const buffer = new ArrayBuffer(HEADER_BYTES + dataBytes);
  const view = new DataView(buffer);
  writeAscii(view, 0, "RIFF");
  view.setUint32(4, HEADER_BYTES - 8 + dataBytes, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, PCM_FORMAT, true);
  view.setUint16(22, MONO, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * BYTES_PER_SAMPLE, true);
  view.setUint16(32, BYTES_PER_SAMPLE, true);
  view.setUint16(34, BITS_PER_SAMPLE, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, dataBytes, true);
  for (let i = 0; i < samples.length; i += 1) {
    view.setInt16(HEADER_BYTES + i * BYTES_PER_SAMPLE, toPcm16(samples[i] ?? 0), true);
  }
  return new Uint8Array(buffer);
}

/** Resamples captured audio to the server's 16 kHz mono format and encodes it as WAV. */
export function toWav16k(samples: Float32Array, sampleRate: number): AudioBytes {
  return encodeWav16(resampleLinear(samples, sampleRate, WAV_SAMPLE_RATE), WAV_SAMPLE_RATE);
}
