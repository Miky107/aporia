import { describe, expect, it } from "vitest";
import { DomainError } from "../domain/errors.js";
import type { Logger } from "../ports/observability.js";
import {
  SpeechError,
  type SpeechPort,
  type SynthesizeInput,
  type TranscribeInput,
} from "../ports/speech.js";
import { createSpeechService, type SpeechLimits } from "./speech-service.js";

const LIMITS: SpeechLimits = {
  maxAudioBytes: 1024,
  maxTtsChars: 20,
  audioTypes: ["audio/wav", "audio/webm"],
};
const HEARD_TEXT = "hola mundo";

interface Entry {
  readonly level: string;
  readonly fields: unknown;
  readonly message: string;
}

function recordingLogger(): { readonly logger: Logger; readonly entries: Entry[] } {
  const entries: Entry[] = [];
  const record = (level: string) => (fields: unknown, message: string) => {
    entries.push({ level, fields, message });
  };
  return {
    logger: {
      debug: record("debug"),
      info: record("info"),
      warn: record("warn"),
      error: record("error"),
    },
    entries,
  };
}

/** A port that answers with fixed text and records what the engines received. */
function fakeSpeech(): {
  readonly port: SpeechPort;
  readonly heard: TranscribeInput[];
  readonly spoken: SynthesizeInput[];
} {
  const heard: TranscribeInput[] = [];
  const spoken: SynthesizeInput[] = [];
  return {
    heard,
    spoken,
    port: {
      stt: {
        transcribe: (input) => {
          heard.push(input);
          return Promise.resolve({ text: HEARD_TEXT, language: "es" });
        },
      },
      tts: {
        synthesize: (input) => {
          spoken.push(input);
          return Promise.resolve({
            audio: new Uint8Array([82, 73, 70, 70]),
            mimeType: "audio/wav",
          });
        },
      },
    },
  };
}

async function kindOf(work: Promise<unknown>): Promise<string> {
  try {
    await work;
  } catch (error) {
    return error instanceof DomainError ? error.kind : "other";
  }
  return "resolved";
}

const AUDIO = new Uint8Array([1, 2, 3]);

describe("speech service transcription", () => {
  it("passes validated audio to the engine and returns its result", async () => {
    const { port, heard } = fakeSpeech();
    const { logger } = recordingLogger();
    const service = createSpeechService({ speech: port, limits: LIMITS, logger });

    const result = await service.transcribe({ audio: AUDIO, mimeType: "audio/wav", lang: "es" });

    expect(result).toEqual({ text: HEARD_TEXT, language: "es" });
    expect(heard[0]).toMatchObject({ mimeType: "audio/wav", lang: "es" });
  });

  it("logs sizes and language but never the transcript", async () => {
    const { port } = fakeSpeech();
    const { logger, entries } = recordingLogger();
    await createSpeechService({ speech: port, limits: LIMITS, logger }).transcribe({
      audio: AUDIO,
      mimeType: "audio/wav",
      lang: "es",
    });

    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ message: "speech transcribed" });
    expect(entries[0]?.fields).toMatchObject({ bytes: 3, lang: "es", chars: HEARD_TEXT.length });
    expect(JSON.stringify(entries)).not.toContain(HEARD_TEXT);
  });

  it("rejects empty audio as invalid without calling the engine", async () => {
    const { port, heard } = fakeSpeech();
    const { logger } = recordingLogger();
    const kind = await kindOf(
      createSpeechService({ speech: port, limits: LIMITS, logger }).transcribe({
        audio: new Uint8Array(0),
        mimeType: "audio/wav",
        lang: "es",
      }),
    );
    expect(kind).toBe("invalid");
    expect(heard).toHaveLength(0);
  });

  it("rejects a media type outside the allow-list as invalid without calling the engine", async () => {
    const { port, heard } = fakeSpeech();
    const { logger } = recordingLogger();
    const kind = await kindOf(
      createSpeechService({ speech: port, limits: LIMITS, logger }).transcribe({
        audio: AUDIO,
        mimeType: "audio/flac",
        lang: "es",
      }),
    );
    expect(kind).toBe("invalid");
    expect(heard).toHaveLength(0);
  });
});

describe("speech service synthesis", () => {
  it("trims the text before it reaches the engine", async () => {
    const { port, spoken } = fakeSpeech();
    const { logger } = recordingLogger();
    const result = await createSpeechService({ speech: port, limits: LIMITS, logger }).synthesize({
      text: "  hola  ",
      lang: "es",
    });
    expect(spoken[0]).toEqual({ text: "hola", lang: "es" });
    expect(result.mimeType).toBe("audio/wav");
  });

  it("rejects blank text as invalid", async () => {
    const { port, spoken } = fakeSpeech();
    const { logger } = recordingLogger();
    expect(
      await kindOf(
        createSpeechService({ speech: port, limits: LIMITS, logger }).synthesize({
          text: "   ",
          lang: "es",
        }),
      ),
    ).toBe("invalid");
    expect(spoken).toHaveLength(0);
  });

  it("counts the limit after trimming and accepts text exactly at the limit", async () => {
    const { port, spoken } = fakeSpeech();
    const { logger } = recordingLogger();
    const service = createSpeechService({ speech: port, limits: LIMITS, logger });
    await service.synthesize({ text: `  ${"a".repeat(20)}  `, lang: "es" });
    expect(spoken[0]?.text).toHaveLength(20);
    expect(await kindOf(service.synthesize({ text: "a".repeat(21), lang: "es" }))).toBe("invalid");
  });

  it("logs sizes and language but never the synthesized text", async () => {
    const { port } = fakeSpeech();
    const { logger, entries } = recordingLogger();
    await createSpeechService({ speech: port, limits: LIMITS, logger }).synthesize({
      text: "Tu respuesta secreta",
      lang: "es",
    });
    expect(entries).toEqual([expect.objectContaining({ message: "speech synthesized" })]);
    expect(JSON.stringify(entries)).not.toContain("secreta");
  });

  it("passes engine failures through unchanged so the route can map the reason", async () => {
    const port: SpeechPort = {
      stt: { transcribe: () => Promise.reject(new SpeechError("timeout", "slow")) },
      tts: { synthesize: () => Promise.reject(new SpeechError("unavailable", "down")) },
    };
    const { logger } = recordingLogger();
    const service = createSpeechService({ speech: port, limits: LIMITS, logger });
    await expect(service.synthesize({ text: "Hola", lang: "es" })).rejects.toMatchObject({
      reason: "unavailable",
    });
    await expect(
      service.transcribe({ audio: AUDIO, mimeType: "audio/wav", lang: "es" }),
    ).rejects.toBeInstanceOf(SpeechError);
  });
});

describe("speech service latency", () => {
  it("logs one line per sample, with a null turn id when the client sends none", () => {
    const { port } = fakeSpeech();
    const { logger, entries } = recordingLogger();
    createSpeechService({ speech: port, limits: LIMITS, logger }).reportLatency([
      { stage: "capture", ms: 120 },
      { stage: "first_audio", ms: 900, turnId: "turn-1" },
    ]);
    expect(entries).toEqual([
      {
        level: "info",
        message: "voice latency",
        fields: { stage: "capture", ms: 120, turnId: null },
      },
      {
        level: "info",
        message: "voice latency",
        fields: { stage: "first_audio", ms: 900, turnId: "turn-1" },
      },
    ]);
  });
});
