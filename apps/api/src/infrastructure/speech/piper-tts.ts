import {
  SpeechError,
  type SynthesizedSpeech,
  type SynthesizeInput,
  type TextToSpeech,
} from "../../ports/speech.js";
import { callEngine, primaryLanguage, readEngineBody, type FetchLike } from "./engine-http.js";

export interface PiperTtsOptions {
  /**
   * One Piper HTTP server per language, because Piper fixes its voice at startup.
   * Keys are BCP-47 tags or primary subtags ("es"); the exact tag wins over the subtag.
   */
  readonly endpoints: Readonly<Record<string, string>>;
  readonly timeoutMs: number;
  readonly fetch?: FetchLike;
}

const DEFAULT_MIME = "audio/wav";

/** Config keys are lowercased by loadConfig, so the lookup lowercases the requested tag the same way. */
function endpointFor(endpoints: Readonly<Record<string, string>>, lang: string): string {
  const tag = lang.toLowerCase();
  const url = endpoints[tag] ?? endpoints[primaryLanguage(tag)];
  if (url === undefined) throw new SpeechError("unavailable", `no voice configured for ${lang}`);
  return url;
}

/** Text-to-speech through the Piper HTTP server: plain text in, WAV bytes out (SPEC-16). */
export function createPiperTts(options: PiperTtsOptions): TextToSpeech {
  const fetchImpl = options.fetch ?? fetch;
  return {
    synthesize: async ({ text, lang }: SynthesizeInput): Promise<SynthesizedSpeech> => {
      const url = endpointFor(options.endpoints, lang);
      const { response, signal } = await callEngine(
        url,
        {
          method: "POST",
          body: text,
          headers: { "content-type": "text/plain; charset=utf-8", accept: DEFAULT_MIME },
        },
        options.timeoutMs,
        fetchImpl,
      );
      const bytes = await readEngineBody(() => response.arrayBuffer(), signal, options.timeoutMs);
      const declared = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
      return {
        audio: new Uint8Array(bytes),
        mimeType: declared === undefined || declared === "" ? DEFAULT_MIME : declared,
      };
    },
  };
}
