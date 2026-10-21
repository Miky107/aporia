import { describe, expect, it } from "vitest";
import { utteranceRequestSchema } from "../session/contracts/http";
import { buildVoiceUtterance } from "./turn";

const MOMENT = "7d3c9a52-1b8e-4f7a-9c2d-5e6f7a8b9c0d";

describe("buildVoiceUtterance", () => {
  it("builds a voice utterance with the trimmed transcript and the voice block", () => {
    const result = buildVoiceUtterance({
      clientSeq: 3,
      text: "  hola  ",
      lang: "es",
      fromMomentId: MOMENT,
      interrupted: true,
      sttConfidence: 0.9,
    });
    expect(result).toStrictEqual({
      clientSeq: 3,
      modality: "voice",
      text: "hola",
      lang: "es",
      fromMomentId: MOMENT,
      voice: { interrupted: true, sttConfidence: 0.9 },
    });
  });

  it("omits sttConfidence when the engine did not report one, and nulls a missing moment", () => {
    const result = buildVoiceUtterance({
      clientSeq: 0,
      text: "hola",
      lang: "es",
      interrupted: false,
    });
    expect(result.fromMomentId).toBeNull();
    expect(result.voice).toStrictEqual({ interrupted: false });
  });

  it("produces a body the web request schema accepts", () => {
    const result = buildVoiceUtterance({
      clientSeq: 1,
      text: "hola",
      lang: "es",
      fromMomentId: MOMENT,
      interrupted: false,
      sttConfidence: 0.42,
    });
    expect(utteranceRequestSchema.safeParse(result).success).toBe(true);
  });
});
