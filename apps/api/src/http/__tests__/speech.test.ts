import { afterEach, describe, expect, it } from "vitest";
import type { Root } from "../../composition/index.js";
import type { Logger } from "../../ports/observability.js";
import {
  SpeechError,
  type SpeechPort,
  type SynthesizeInput,
  type TranscribeInput,
} from "../../ports/speech.js";
import { createTestApp, TEST_WEB_ORIGIN, type TestApp } from "../../test-support/app.js";
import { tokenFor } from "../../test-support/tokens.js";

const MIB = 1024 * 1024;
const WAV = new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0]);
const TWO_MIB_PLUS_ONE = 2 * MIB + 1;
const ENGINE_DETAIL = "http://whisper.internal:8000 refused the connection";

let current: TestApp | undefined;
afterEach(async () => {
  await current?.root.shutdown();
  current = undefined;
});

interface Fake {
  readonly port: SpeechPort;
  readonly heard: TranscribeInput[];
  readonly spoken: SynthesizeInput[];
}

/** A speech port that succeeds, or fails every call with `failure` and a message that must never reach the client. */
function fakeSpeech(failure?: SpeechError): Fake {
  const heard: TranscribeInput[] = [];
  const spoken: SynthesizeInput[] = [];
  return {
    heard,
    spoken,
    port: {
      stt: {
        transcribe: (input) => {
          heard.push(input);
          return failure === undefined
            ? Promise.resolve({ text: "hola", language: "es" })
            : Promise.reject(failure);
        },
      },
      tts: {
        synthesize: (input) => {
          spoken.push(input);
          return failure === undefined
            ? Promise.resolve({ audio: WAV, mimeType: "audio/wav" })
            : Promise.reject(failure);
        },
      },
    },
  };
}

function recordingLogger(): {
  readonly logger: Logger;
  readonly infos: { readonly message: string; readonly fields: unknown }[];
} {
  const infos: { readonly message: string; readonly fields: unknown }[] = [];
  return {
    logger: {
      debug: () => undefined,
      info: (fields, message) => {
        infos.push({ message, fields });
      },
      warn: () => undefined,
      error: () => undefined,
    },
    infos,
  };
}

function boot(speech: SpeechPort, logger?: Logger): TestApp {
  current = createTestApp({ speech, logger });
  return current;
}

interface SendOptions {
  readonly body?: BodyInit;
  readonly contentType?: string;
  readonly anonymous?: boolean;
}

interface Sent {
  readonly status: number;
  readonly contentType: string | null;
  readonly headers: Headers;
  readonly bytes: Uint8Array;
  readonly json: unknown;
}

async function send(
  app: Root["app"],
  method: string,
  path: string,
  options: SendOptions = {},
): Promise<Sent> {
  const headers: Record<string, string> = {};
  if (options.contentType !== undefined) headers["content-type"] = options.contentType;
  // An anonymous unsafe request must name the web origin, or the CSRF guard answers 403 before auth can answer 401.
  if (options.anonymous === true) headers.origin = TEST_WEB_ORIGIN;
  else headers.authorization = `Bearer ${await tokenFor(app)}`;
  const response = await app.request(path, {
    method,
    headers,
    ...(options.body === undefined ? {} : { body: options.body }),
  });
  const bytes = new Uint8Array(await response.arrayBuffer());
  const contentType = response.headers.get("content-type");
  const isJson = contentType?.includes("json") === true && bytes.byteLength > 0;
  const json: unknown = isJson
    ? (JSON.parse(new TextDecoder().decode(bytes)) as unknown)
    : undefined;
  return { status: response.status, contentType, headers: response.headers, bytes, json };
}

const transcribe = (
  app: Root["app"],
  body: BodyInit,
  contentType: string,
  lang = "es",
): Promise<Sent> =>
  send(app, "POST", `/v1/speech/transcriptions?lang=${lang}`, { body, contentType });

const synthesize = (app: Root["app"], payload: unknown): Promise<Sent> =>
  send(app, "POST", "/v1/speech/synthesis", {
    body: JSON.stringify(payload),
    contentType: "application/json",
  });

describe("speech transcription route", () => {
  it("accepts audio with parameters on the media type and returns text and language", async () => {
    const fake = fakeSpeech();
    const { app } = boot(fake.port);

    const res = await transcribe(app, WAV, "Audio/WAV; codecs=1", "es-MX");

    expect(res.status).toBe(200);
    expect(res.json).toEqual({ text: "hola", language: "es" });
    expect(fake.heard[0]).toMatchObject({ mimeType: "audio/wav", lang: "es-MX" });
    expect(fake.heard[0]?.audio).toEqual(WAV);
  });

  it("answers 415 for a media type outside the allow-list before reading the body", async () => {
    const fake = fakeSpeech();
    const { app } = boot(fake.port);
    const res = await transcribe(app, WAV, "text/plain");
    expect(res.status).toBe(415);
    expect(fake.heard).toHaveLength(0);
  });

  it("answers 400 for a missing or malformed language", async () => {
    const { app } = boot(fakeSpeech().port);
    expect(
      (
        await send(app, "POST", "/v1/speech/transcriptions", {
          body: WAV,
          contentType: "audio/wav",
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await send(app, "POST", "/v1/speech/transcriptions?lang=not%20a%20tag", {
          body: WAV,
          contentType: "audio/wav",
        })
      ).status,
    ).toBe(400);
  });

  it("answers 413 when the streamed body passes the audio cap, even without a declared length", async () => {
    const fake = fakeSpeech();
    const { app } = boot(fake.port);
    const res = await transcribe(app, new Uint8Array(TWO_MIB_PLUS_ONE), "audio/wav");
    expect(res.status).toBe(413);
    expect(res.contentType).toContain("application/problem+json");
    expect(fake.heard).toHaveLength(0);
  });
});

describe("speech transcription route size limit and engine failures", () => {
  it("answers 413 before reading when the declared length passes the audio cap", async () => {
    const fake = fakeSpeech();
    const { app } = boot(fake.port);
    const res = await app.request("/v1/speech/transcriptions?lang=es", {
      method: "POST",
      headers: {
        "content-type": "audio/wav",
        "content-length": String(TWO_MIB_PLUS_ONE),
        authorization: `Bearer ${await tokenFor(app)}`,
      },
      body: WAV,
    });
    expect(res.status).toBe(413);
    expect(fake.heard).toHaveLength(0);
  });

  it.each([
    ["unavailable", 503, "speech-unavailable"],
    ["timeout", 504, "speech-timeout"],
    ["rejected", 422, "speech-rejected"],
  ] as const)(
    "maps an engine %s failure to %i %s without its detail",
    async (reason, status, code) => {
      const { app } = boot(fakeSpeech(new SpeechError(reason, ENGINE_DETAIL)).port);
      const res = await transcribe(app, WAV, "audio/wav");
      expect(res.status).toBe(status);
      expect(res.contentType).toContain("application/problem+json");
      expect(res.json).toMatchObject({ status, type: `https://aporia.dev/problems/${code}` });
      expect(new TextDecoder().decode(res.bytes)).not.toContain("whisper.internal");
    },
  );
});

describe("speech synthesis route", () => {
  it("returns the engine audio with its media type and no-store caching", async () => {
    const fake = fakeSpeech();
    const { app } = boot(fake.port);

    const res = await synthesize(app, { text: "  Hola  ", lang: "es" });

    expect(res.status).toBe(200);
    expect(res.contentType).toBe("audio/wav");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.bytes).toEqual(WAV);
    expect(fake.spoken[0]).toEqual({ text: "Hola", lang: "es" });
  });

  it("accepts a JSON body above the 16 KB text cap, because the audio routes apply their own cap", async () => {
    const fake = fakeSpeech();
    const { app } = boot(fake.port);
    const payload = { text: `Hola${" ".repeat(20_000)}`, lang: "es" };
    expect(JSON.stringify(payload).length).toBeGreaterThan(16_384);

    const res = await synthesize(app, payload);

    expect(res.status).toBe(200);
    expect(fake.spoken[0]?.text).toBe("Hola");
  });

  it("keeps the 16 KB text cap on routes that are not audio", async () => {
    const { app } = boot(fakeSpeech().port);
    const res = await send(app, "POST", "/v1/threads", {
      body: JSON.stringify({ goal: "x".repeat(17_000) }),
      contentType: "application/json",
    });
    expect(res.status).toBe(413);
  });

  it("rejects text over the synthesis limit as unprocessable without calling the engine", async () => {
    const fake = fakeSpeech();
    const { app } = boot(fake.port);
    const res = await synthesize(app, { text: "a".repeat(1201), lang: "es" });
    expect(res.status).toBe(422);
    expect(fake.spoken).toHaveLength(0);
  });

  it("rejects blank text with 400 and malformed JSON with 400", async () => {
    const fake = fakeSpeech();
    const { app } = boot(fake.port);
    expect((await synthesize(app, { text: "   ", lang: "es" })).status).toBe(400);
    const malformed = await send(app, "POST", "/v1/speech/synthesis", {
      body: "{nope",
      contentType: "application/json",
    });
    expect(malformed.status).toBe(400);
    expect(malformed.json).toMatchObject({ type: "https://aporia.dev/problems/malformed-json" });
    expect(fake.spoken).toHaveLength(0);
  });

  it("maps a synthesis timeout to 504", async () => {
    const { app } = boot(fakeSpeech(new SpeechError("timeout", ENGINE_DETAIL)).port);
    const res = await synthesize(app, { text: "Hola", lang: "es" });
    expect(res.status).toBe(504);
    expect(res.json).toMatchObject({ type: "https://aporia.dev/problems/speech-timeout" });
  });
});

describe("speech latency route", () => {
  it("answers 204 and logs each sample", async () => {
    const { logger, infos } = recordingLogger();
    const { app } = boot(fakeSpeech().port, logger);

    const res = await send(app, "POST", "/v1/speech/latency", {
      body: JSON.stringify({
        samples: [
          { stage: "capture", ms: 120 },
          { stage: "first_audio", ms: 900, turnId: "turn-1" },
        ],
      }),
      contentType: "application/json",
    });

    expect(res.status).toBe(204);
    expect(res.bytes.byteLength).toBe(0);
    expect(
      infos.filter((entry) => entry.message === "voice latency").map((entry) => entry.fields),
    ).toEqual([
      { stage: "capture", ms: 120, turnId: null },
      { stage: "first_audio", ms: 900, turnId: "turn-1" },
    ]);
  });

  it("rejects unknown stages, empty batches and oversized batches with 400", async () => {
    const { app } = boot(fakeSpeech().port);
    const post = (payload: unknown) =>
      send(app, "POST", "/v1/speech/latency", {
        body: JSON.stringify(payload),
        contentType: "application/json",
      });
    expect((await post({ samples: [{ stage: "lunch", ms: 1 }] })).status).toBe(400);
    expect((await post({ samples: [] })).status).toBe(400);
    const tooMany = Array.from({ length: 51 }, () => ({ stage: "capture", ms: 1 }));
    expect((await post({ samples: tooMany })).status).toBe(400);
  });
});

describe("speech routes authentication", () => {
  it("requires a bearer token", async () => {
    const { app } = boot(fakeSpeech().port);
    const res = await send(app, "POST", "/v1/speech/synthesis", {
      body: JSON.stringify({ text: "Hola", lang: "es" }),
      contentType: "application/json",
      anonymous: true,
    });
    expect(res.status).toBe(401);
  });
});
