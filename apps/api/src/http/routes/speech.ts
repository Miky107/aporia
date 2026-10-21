import type { AppServices } from "../../application/services.js";
import { SpeechError, type AudioBytes } from "../../ports/speech.js";
import { API_BASE_PATH, defineRoute, type RouteEntry } from "../route.js";
import { HttpProblem } from "../problem.js";
import { jsonResponse } from "../responses.js";
import {
  latencyBodySchema,
  synthesisBodySchema,
  transcribeQuerySchema,
} from "../schemas/speech.js";
import { parseWith } from "../validation.js";

/**
 * Audio routes read their own body under `maxAudioBytes`, so app.ts skips the 16 KB text cap for them.
 * Every other route keeps the text cap.
 */
export const SPEECH_BODY_EXEMPT_PATHS: ReadonlySet<string> = new Set([
  `${API_BASE_PATH}/speech/transcriptions`,
  `${API_BASE_PATH}/speech/synthesis`,
]);

type SpeechServices = Pick<AppServices, "speech">;

/** Client-facing wording for each engine failure. Engine messages (hosts, status text) stay in the logs. */
function speechProblem(error: SpeechError): HttpProblem {
  switch (error.reason) {
    case "timeout":
      return new HttpProblem(
        { status: 504, code: "speech-timeout", title: "Speech engine timed out" },
        "The speech engine did not answer in time",
      );
    case "rejected":
      return new HttpProblem(
        { status: 422, code: "speech-rejected", title: "Speech engine refused the input" },
        "The speech engine refused this input",
      );
    case "unavailable":
      return new HttpProblem(
        { status: 503, code: "speech-unavailable", title: "Speech unavailable" },
        "The speech engine is unavailable",
      );
  }
}

async function withSpeechFailures<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof SpeechError) throw speechProblem(error);
    throw error;
  }
}

function tooLarge(maxBytes: number): HttpProblem {
  return new HttpProblem(
    { status: 413, code: "payload-too-large", title: "Payload too large" },
    `The request body exceeds ${String(maxBytes)} bytes`,
  );
}

/** Reads the whole body and stops as soon as it passes `maxBytes`, whether or not the client declared a length. */
async function readCapped(request: Request, maxBytes: number): Promise<AudioBytes> {
  const declared = request.headers.get("content-length");
  if (declared !== null && Number(declared) > maxBytes) throw tooLarge(maxBytes);
  if (request.body === null) return new Uint8Array(new ArrayBuffer(0));
  const reader = request.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let total = 0;
  let next = await reader.read();
  while (!next.done) {
    total += next.value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw tooLarge(maxBytes);
    }
    chunks.push(next.value);
    next = await reader.read();
  }
  const bytes = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/** The media type without parameters, lowercased: "audio/WAV; codecs=1" becomes "audio/wav". */
function bareMediaType(header: string | undefined): string {
  return (header ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
}

function parseJsonBytes(bytes: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    throw new HttpProblem(
      { status: 400, code: "malformed-json", title: "Malformed JSON" },
      "Request body is not valid JSON",
    );
  }
}

export function speechRoutes(services: SpeechServices): readonly RouteEntry[] {
  const { speech } = services;
  return [
    {
      operationId: "transcribeSpeech",
      method: "post",
      path: "/speech/transcriptions",
      access: "principal",
      handle: async (c) => {
        const query = parseWith(transcribeQuerySchema, c.req.query(), "query");
        const mimeType = bareMediaType(c.req.header("content-type"));
        if (!speech.limits.audioTypes.includes(mimeType)) {
          throw new HttpProblem(
            { status: 415, code: "unsupported-media-type", title: "Unsupported media type" },
            `Audio must be one of: ${speech.limits.audioTypes.join(", ")}`,
          );
        }
        const audio = await readCapped(c.req.raw, speech.limits.maxAudioBytes);
        const result = await withSpeechFailures(() =>
          speech.transcribe({ audio, mimeType, lang: query.lang }),
        );
        return jsonResponse({ text: result.text, language: result.language }, 200);
      },
    },
    {
      operationId: "synthesizeSpeech",
      method: "post",
      path: "/speech/synthesis",
      access: "principal",
      handle: async (c) => {
        const bytes = await readCapped(c.req.raw, speech.limits.maxAudioBytes);
        const body = parseWith(synthesisBodySchema, parseJsonBytes(bytes), "body");
        const result = await withSpeechFailures(() => speech.synthesize(body));
        return new Response(result.audio, {
          status: 200,
          headers: { "content-type": result.mimeType, "cache-control": "no-store" },
        });
      },
    },
    defineRoute({
      operationId: "reportSpeechLatency",
      method: "post",
      path: "/speech/latency",
      access: "principal",
      body: latencyBodySchema,
      responses: { 204: null },
      handler: ({ body }) => {
        speech.reportLatency(body.samples);
        return Promise.resolve({ status: 204 });
      },
    }),
  ];
}
