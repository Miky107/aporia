import { z } from "zod";
import {
  SpeechError,
  type SpeechToText,
  type TranscribeInput,
  type Transcription,
} from "../../ports/speech.js";
import { callEngine, primaryLanguage, readEngineBody, type FetchLike } from "./engine-http.js";

export interface OpenAiCompatibleSttOptions {
  /** Server root, for example http://whisper:8000. The path /v1/audio/transcriptions is appended. */
  readonly baseUrl: string;
  readonly model: string;
  readonly timeoutMs: number;
  readonly fetch?: FetchLike;
}

const EXTENSIONS: Readonly<Record<string, string>> = {
  "audio/wav": "wav",
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
};

const TranscriptionBody = z.object({ text: z.string(), language: z.string().optional() });

/** Speech-to-text through an OpenAI-compatible multipart endpoint (SPEC-16). */
export function createOpenAiCompatibleStt(options: OpenAiCompatibleSttOptions): SpeechToText {
  const url = `${options.baseUrl.replace(/\/$/u, "")}/v1/audio/transcriptions`;
  const fetchImpl = options.fetch ?? fetch;
  return {
    transcribe: async (input: TranscribeInput): Promise<Transcription> => {
      const form = new FormData();
      const extension = EXTENSIONS[input.mimeType] ?? "bin";
      form.append(
        "file",
        new Blob([input.audio], { type: input.mimeType }),
        `utterance.${extension}`,
      );
      form.append("model", options.model);
      form.append("language", primaryLanguage(input.lang));
      form.append("response_format", "json");
      const { response, signal } = await callEngine(
        url,
        { method: "POST", body: form, headers: { accept: "application/json" } },
        options.timeoutMs,
        fetchImpl,
      );
      const data: unknown = await readEngineBody(() => response.json(), signal, options.timeoutMs);
      const parsed = TranscriptionBody.safeParse(data);
      if (!parsed.success)
        throw new SpeechError("unavailable", "speech engine returned a malformed transcription");
      return { text: parsed.data.text.trim(), language: parsed.data.language ?? null };
    },
  };
}
