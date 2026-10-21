import { describe, expect, it } from "vitest";
import { SpeechError } from "../../ports/speech.js";
import { primaryLanguage, type FetchLike } from "./engine-http.js";
import { createSpeechPort } from "./index.js";
import { createOpenAiCompatibleStt } from "./openai-compatible-stt.js";
import { createPiperTts } from "./piper-tts.js";

const RIFF = new Uint8Array([82, 73, 70, 70]);
const DEADLINE_MS = 1_000;

interface Recorded {
  readonly url: string;
  readonly init: RequestInit;
}

/** Records each call and answers with a fresh Response, since a Response body can be read once. */
function recordingFetch(respond: (url: string) => Response): {
  fetchImpl: FetchLike;
  calls: Recorded[];
} {
  const calls: Recorded[] = [];
  const fetchImpl: FetchLike = (url, init) => {
    calls.push({ url, init: init ?? {} });
    return Promise.resolve(respond(url));
  };
  return { fetchImpl, calls };
}

/** The reason of the SpeechError a promise rejects with, or "resolved" / "other" when it does not. */
async function reasonOf(work: Promise<unknown>): Promise<string> {
  try {
    await work;
  } catch (error) {
    return error instanceof SpeechError ? error.reason : "other";
  }
  return "resolved";
}

/** Never answers on its own; rejects only when the adapter's deadline aborts the request. */
const hangingFetch: FetchLike = (_url, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => {
      reject(new DOMException("aborted", "AbortError"));
    });
  });

/** Answers with headers at once, then stalls the body until the deadline aborts it. */
const stalledBodyFetch: FetchLike = (_url, init) =>
  Promise.resolve(
    new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          init?.signal?.addEventListener("abort", () => {
            controller.error(new DOMException("aborted", "AbortError"));
          });
        },
      }),
    ),
  );

const STT_OPTIONS = { baseUrl: "http://whisper:8000/", model: "whisper-1", timeoutMs: DEADLINE_MS };
const TTS_ENDPOINTS = {
  en: "http://piper-en:5000",
  es: "http://piper-es:5000",
  "es-mx": "http://piper-mx:5000",
};

describe("primaryLanguage", () => {
  it("keeps the primary subtag in lower case", () => {
    expect(primaryLanguage("es-MX")).toBe("es");
    expect(primaryLanguage("EN")).toBe("en");
  });
});

describe("OpenAI-compatible speech-to-text", () => {
  it("posts multipart audio to the transcription path with the primary language", async () => {
    const { fetchImpl, calls } = recordingFetch(() =>
      Response.json({ text: " hola ", language: "es" }),
    );
    const stt = createOpenAiCompatibleStt({ ...STT_OPTIONS, fetch: fetchImpl });

    const result = await stt.transcribe({ audio: RIFF, mimeType: "audio/wav", lang: "es-MX" });

    expect(result).toEqual({ text: "hola", language: "es" });
    expect(calls[0]?.url).toBe("http://whisper:8000/v1/audio/transcriptions");
    const form = calls[0]?.init.body as FormData;
    expect(form.get("model")).toBe("whisper-1");
    expect(form.get("language")).toBe("es");
    expect(form.get("response_format")).toBe("json");
    const file = form.get("file");
    expect(file).toBeInstanceOf(File);
    if (file instanceof File) {
      expect(file.name).toBe("utterance.wav");
      expect(file.type).toBe("audio/wav");
      expect(file.size).toBe(RIFF.byteLength);
    }
  });

  it("names the file after its container", async () => {
    const { fetchImpl, calls } = recordingFetch(() => Response.json({ text: "ok" }));
    await createOpenAiCompatibleStt({ ...STT_OPTIONS, fetch: fetchImpl }).transcribe({
      audio: RIFF,
      mimeType: "audio/mp4",
      lang: "en",
    });
    const file = (calls[0]?.init.body as FormData).get("file");
    expect(file).toBeInstanceOf(File);
    if (file instanceof File) expect(file.name).toBe("utterance.m4a");
  });

  it("reports a null language when the engine does not detect one", async () => {
    const { fetchImpl } = recordingFetch(() => Response.json({ text: "hola" }));
    const result = await createOpenAiCompatibleStt({ ...STT_OPTIONS, fetch: fetchImpl }).transcribe(
      { audio: RIFF, mimeType: "audio/wav", lang: "es" },
    );
    expect(result.language).toBeNull();
  });
});

describe("OpenAI-compatible speech-to-text failures", () => {
  it("maps a 5xx answer and a connection failure to unavailable", async () => {
    const serverError = recordingFetch(() => new Response("boom", { status: 503 })).fetchImpl;
    const refused: FetchLike = () => Promise.reject(new TypeError("fetch failed"));
    const input = { audio: RIFF, mimeType: "audio/wav", lang: "es" };
    expect(
      await reasonOf(
        createOpenAiCompatibleStt({ ...STT_OPTIONS, fetch: serverError }).transcribe(input),
      ),
    ).toBe("unavailable");
    expect(
      await reasonOf(
        createOpenAiCompatibleStt({ ...STT_OPTIONS, fetch: refused }).transcribe(input),
      ),
    ).toBe("unavailable");
  });

  it("maps a 4xx answer to rejected", async () => {
    const { fetchImpl } = recordingFetch(() => new Response("bad audio", { status: 422 }));
    const reason = await reasonOf(
      createOpenAiCompatibleStt({ ...STT_OPTIONS, fetch: fetchImpl }).transcribe({
        audio: RIFF,
        mimeType: "audio/wav",
        lang: "es",
      }),
    );
    expect(reason).toBe("rejected");
  });

  it("maps a missing deadline to timeout", async () => {
    const stt = createOpenAiCompatibleStt({ ...STT_OPTIONS, timeoutMs: 20, fetch: hangingFetch });
    expect(await reasonOf(stt.transcribe({ audio: RIFF, mimeType: "audio/wav", lang: "es" }))).toBe(
      "timeout",
    );
  });
});

describe("OpenAI-compatible speech-to-text malformed answers", () => {
  it("treats a body that is not JSON as unavailable", async () => {
    const { fetchImpl } = recordingFetch(
      () => new Response("<html>gateway</html>", { status: 200 }),
    );
    const reason = await reasonOf(
      createOpenAiCompatibleStt({ ...STT_OPTIONS, fetch: fetchImpl }).transcribe({
        audio: RIFF,
        mimeType: "audio/wav",
        lang: "es",
      }),
    );
    expect(reason).toBe("unavailable");
  });

  it("treats a JSON body without text as a malformed transcription", async () => {
    const { fetchImpl } = recordingFetch(() => Response.json({ words: ["hola"] }));
    const reason = await reasonOf(
      createOpenAiCompatibleStt({ ...STT_OPTIONS, fetch: fetchImpl }).transcribe({
        audio: RIFF,
        mimeType: "audio/wav",
        lang: "es",
      }),
    );
    expect(reason).toBe("unavailable");
  });
});

describe("Piper text-to-speech", () => {
  it("posts the text as plain text to the server of the exact language tag", async () => {
    const { fetchImpl, calls } = recordingFetch(
      () => new Response(RIFF, { headers: { "content-type": "audio/wav" } }),
    );
    const tts = createPiperTts({
      endpoints: TTS_ENDPOINTS,
      timeoutMs: DEADLINE_MS,
      fetch: fetchImpl,
    });

    const result = await tts.synthesize({ text: "Hola", lang: "es-MX" });

    expect(calls[0]?.url).toBe("http://piper-mx:5000");
    expect(calls[0]?.init.body).toBe("Hola");
    expect(new Headers(calls[0]?.init.headers).get("content-type")).toMatch(/^text\/plain/u);
    expect(result.mimeType).toBe("audio/wav");
    expect(result.audio).toEqual(RIFF);
  });

  it("matches the language tag case-insensitively", async () => {
    const { fetchImpl, calls } = recordingFetch(() => new Response(RIFF));
    await createPiperTts({
      endpoints: TTS_ENDPOINTS,
      timeoutMs: DEADLINE_MS,
      fetch: fetchImpl,
    }).synthesize({ text: "Hola", lang: "ES-mx" });
    expect(calls[0]?.url).toBe("http://piper-mx:5000");
  });

  it("falls back to the primary subtag when the exact tag has no server", async () => {
    const { fetchImpl, calls } = recordingFetch(() => new Response(RIFF));
    await createPiperTts({
      endpoints: TTS_ENDPOINTS,
      timeoutMs: DEADLINE_MS,
      fetch: fetchImpl,
    }).synthesize({ text: "Hello", lang: "en-US" });
    expect(calls[0]?.url).toBe("http://piper-en:5000");
  });
});

describe("Piper text-to-speech unconfigured languages and media types", () => {
  it("answers unavailable without calling any server for an unconfigured language", async () => {
    const { fetchImpl, calls } = recordingFetch(() => new Response(RIFF));
    const reason = await reasonOf(
      createPiperTts({
        endpoints: TTS_ENDPOINTS,
        timeoutMs: DEADLINE_MS,
        fetch: fetchImpl,
      }).synthesize({ text: "Bonjour", lang: "fr" }),
    );
    expect(reason).toBe("unavailable");
    expect(calls).toHaveLength(0);
  });

  it("defaults the media type to WAV when the server declares none", async () => {
    const { fetchImpl } = recordingFetch(() => new Response(RIFF));
    const result = await createPiperTts({
      endpoints: TTS_ENDPOINTS,
      timeoutMs: DEADLINE_MS,
      fetch: fetchImpl,
    }).synthesize({ text: "Hola", lang: "es" });
    expect(result.mimeType).toBe("audio/wav");
  });
});

describe("Piper text-to-speech failures", () => {
  it("maps a refused answer to rejected and a server error to unavailable", async () => {
    const refused = recordingFetch(() => new Response("too long", { status: 400 })).fetchImpl;
    const broken = recordingFetch(() => new Response("oops", { status: 500 })).fetchImpl;
    expect(
      await reasonOf(
        createPiperTts({
          endpoints: TTS_ENDPOINTS,
          timeoutMs: DEADLINE_MS,
          fetch: refused,
        }).synthesize({ text: "x", lang: "es" }),
      ),
    ).toBe("rejected");
    expect(
      await reasonOf(
        createPiperTts({
          endpoints: TTS_ENDPOINTS,
          timeoutMs: DEADLINE_MS,
          fetch: broken,
        }).synthesize({ text: "x", lang: "es" }),
      ),
    ).toBe("unavailable");
  });

  it("maps a server that never answers to timeout", async () => {
    const tts = createPiperTts({ endpoints: TTS_ENDPOINTS, timeoutMs: 20, fetch: hangingFetch });
    expect(await reasonOf(tts.synthesize({ text: "Hola", lang: "es" }))).toBe("timeout");
  });

  it("maps a body that stalls after the headers to timeout, not to a hang", async () => {
    const tts = createPiperTts({
      endpoints: TTS_ENDPOINTS,
      timeoutMs: 20,
      fetch: stalledBodyFetch,
    });
    expect(await reasonOf(tts.synthesize({ text: "Hola", lang: "es" }))).toBe("timeout");
  });
});

describe("createSpeechPort", () => {
  it("answers unavailable from both engines when none are configured", async () => {
    const port = createSpeechPort({
      sttModel: "whisper-1",
      ttsEndpoints: {},
      timeoutMs: DEADLINE_MS,
    });
    expect(
      await reasonOf(port.stt.transcribe({ audio: RIFF, mimeType: "audio/wav", lang: "es" })),
    ).toBe("unavailable");
    expect(await reasonOf(port.tts.synthesize({ text: "Hola", lang: "es" }))).toBe("unavailable");
  });

  it("wires both configured engines to the injected fetch", async () => {
    const { fetchImpl, calls } = recordingFetch((url) =>
      url.endsWith("/v1/audio/transcriptions")
        ? Response.json({ text: "hola" })
        : new Response(RIFF),
    );
    const port = createSpeechPort(
      {
        sttBaseUrl: "http://whisper:8000",
        sttModel: "whisper-1",
        ttsEndpoints: TTS_ENDPOINTS,
        timeoutMs: DEADLINE_MS,
      },
      fetchImpl,
    );
    expect(
      (await port.stt.transcribe({ audio: RIFF, mimeType: "audio/wav", lang: "es" })).text,
    ).toBe("hola");
    await port.tts.synthesize({ text: "Hola", lang: "es" });
    expect(calls.map((call) => call.url)).toEqual([
      "http://whisper:8000/v1/audio/transcriptions",
      "http://piper-es:5000",
    ]);
  });
});
