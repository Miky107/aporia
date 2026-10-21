import { describe, expect, it } from "vitest";
import { loadConfig } from "./config.js";

const MEMORY = { APORIA_PERSISTENCE: "memory" };

describe("speech configuration", () => {
  it("defaults to no engines, whisper-1 and an 8 second deadline", () => {
    const config = loadConfig(MEMORY);
    expect(config).toMatchObject({
      APORIA_STT_MODEL: "whisper-1",
      APORIA_SPEECH_TIMEOUT_MS: 8_000,
      ttsEndpoints: {},
    });
    expect(config.APORIA_STT_BASE_URL).toBeUndefined();
  });

  it("parses language-to-server pairs and lowercases the keys", () => {
    const config = loadConfig({
      ...MEMORY,
      APORIA_TTS_ENDPOINTS: "EN=http://piper-en:5000, es-MX=http://piper-mx:5000 ,",
    });
    expect(config.ttsEndpoints).toEqual({
      en: "http://piper-en:5000",
      "es-mx": "http://piper-mx:5000",
    });
  });

  it("fails fast on an entry without a language or with a target that is not a URL", () => {
    expect(() => loadConfig({ ...MEMORY, APORIA_TTS_ENDPOINTS: "http://piper:5000" })).toThrow(
      /APORIA_TTS_ENDPOINTS/u,
    );
    expect(() => loadConfig({ ...MEMORY, APORIA_TTS_ENDPOINTS: "es=not a url" })).toThrow(
      /APORIA_TTS_ENDPOINTS/u,
    );
  });

  it("rejects a speech deadline below the 500 ms floor and a malformed STT base URL", () => {
    expect(() => loadConfig({ ...MEMORY, APORIA_SPEECH_TIMEOUT_MS: "100" })).toThrow();
    expect(() => loadConfig({ ...MEMORY, APORIA_STT_BASE_URL: "whisper" })).toThrow();
  });
});
