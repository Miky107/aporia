import { describe, expect, it, vi } from "vitest";
import { ApiError, type FetchLike } from "../session/api/http";
import { VoiceError, type AudioBytes, type VoiceErrorReason } from "./ports";
import {
  type AudioPlayer,
  type AudioPlayerDeps,
  clampMs,
  createAudioElementPlayer,
  createLatencyReporter,
  createServerStt,
  createServerTts,
  reasonFor,
  toVoiceError,
  withDeadline,
} from "./serverSpeech";

interface Recorded {
  readonly url: string;
  readonly init: RequestInit | undefined;
}

type Responder = (url: string, init: RequestInit | undefined) => Response | Promise<Response>;

function recordingFetch(respond: Responder): { fetch: FetchLike; calls: Recorded[] } {
  const calls: Recorded[] = [];
  const fetch: FetchLike = (input, init) => {
    calls.push({ url: input, init });
    return Promise.resolve(respond(input, init));
  };
  return { fetch, calls };
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function problem(status: number, code: string): Response {
  return new Response(JSON.stringify({ type: `https://aporia.dev/problems/${code}`, status }), {
    status,
    headers: { "content-type": "application/problem+json" },
  });
}

/** Never answers; rejects only when the request signal aborts, like a stalled connection. */
function hangUntilAborted(init: RequestInit | undefined): Promise<Response> {
  return new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => {
      reject(new Error("aborted"));
    });
  });
}

function bodyText(call: Recorded | undefined): string {
  const body = call?.init?.body;
  return typeof body === "string" ? body : "";
}

async function reasonOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return "resolved";
  } catch (error) {
    return error instanceof VoiceError ? error.reason : `not a VoiceError: ${String(error)}`;
  }
}

function wav(): AudioBytes {
  return new Uint8Array(new ArrayBuffer(4));
}

describe("createServerStt", () => {
  it("posts the WAV bytes to the language route and returns the transcript", async () => {
    const { fetch, calls } = recordingFetch(() => json(200, { text: "hola", language: "es" }));
    const audio = wav();
    const result = await createServerStt({ fetch }).transcribe({ audio, lang: "es" });
    expect(result).toStrictEqual({ text: "hola", language: "es" });
    const [call] = calls;
    expect(call?.url).toBe("/api/v1/speech/transcriptions?lang=es");
    expect(call?.init?.method).toBe("POST");
    expect(call?.init?.body).toBe(audio);
    expect(call?.init?.headers).toMatchObject({ "content-type": "audio/wav" });
    expect(call?.init?.credentials).toBe("include");
  });

  it("returns a null language when the engine did not report one", async () => {
    const { fetch } = recordingFetch(() => json(200, { text: "", language: null }));
    const result = await createServerStt({ fetch }).transcribe({ audio: wav(), lang: "es" });
    expect(result).toStrictEqual({ text: "", language: null });
  });

  it("maps a rejected utterance to rejected", async () => {
    const { fetch } = recordingFetch(() => problem(422, "speech-rejected"));
    expect(
      await reasonOf(createServerStt({ fetch }).transcribe({ audio: wav(), lang: "es" })),
    ).toBe("rejected");
  });

  it("maps an unavailable engine to unavailable and a rate limit to limited", async () => {
    const unavailable = recordingFetch(() => problem(503, "speech-unavailable")).fetch;
    const limited = recordingFetch(() => problem(429, "rate-limited")).fetch;
    expect(
      await reasonOf(
        createServerStt({ fetch: unavailable }).transcribe({ audio: wav(), lang: "es" }),
      ),
    ).toBe("unavailable");
    expect(
      await reasonOf(createServerStt({ fetch: limited }).transcribe({ audio: wav(), lang: "es" })),
    ).toBe("limited");
  });

  it("treats a body that does not match the contract as unavailable", async () => {
    const { fetch } = recordingFetch(() => json(200, { text: 3 }));
    expect(
      await reasonOf(createServerStt({ fetch }).transcribe({ audio: wav(), lang: "es" })),
    ).toBe("unavailable");
  });

  it("aborts a stalled request at the deadline and reports a timeout", async () => {
    const { fetch } = recordingFetch((_url, init) => hangUntilAborted(init));
    const stt = createServerStt({ fetch, timeoutMs: 20 });
    expect(await reasonOf(stt.transcribe({ audio: wav(), lang: "es" }))).toBe("timeout");
  });
});

function recordingPlayer(): { player: AudioPlayer; clips: Blob[] } {
  const clips: Blob[] = [];
  const player: AudioPlayer = {
    play: (clip, _signal, onStart) => {
      clips.push(clip);
      onStart();
      return Promise.resolve();
    },
  };
  return { player, clips };
}

describe("createServerTts", () => {
  it("posts the sentence as JSON and plays the returned audio", async () => {
    const { fetch, calls } = recordingFetch(
      () =>
        new Response(new Uint8Array([1, 2, 3]), {
          status: 200,
          headers: { "content-type": "audio/wav" },
        }),
    );
    const { player, clips } = recordingPlayer();
    const onStart = vi.fn();
    await createServerTts({ fetch, player }).speak(
      { text: "Hola", lang: "es" },
      new AbortController().signal,
      onStart,
    );
    expect(calls[0]?.url).toBe("/api/v1/speech/synthesis");
    expect(JSON.parse(bodyText(calls[0]))).toStrictEqual({ text: "Hola", lang: "es" });
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(clips[0]?.type).toBe("audio/wav");
  });

  it("does nothing when the signal is already aborted", async () => {
    const { fetch, calls } = recordingFetch(
      () => new Response(new Uint8Array([1]), { status: 200 }),
    );
    const { player, clips } = recordingPlayer();
    const controller = new AbortController();
    controller.abort();
    const onStart = vi.fn();
    await createServerTts({ fetch, player }).speak(
      { text: "Hola", lang: "es" },
      controller.signal,
      onStart,
    );
    expect(calls).toHaveLength(0);
    expect(clips).toHaveLength(0);
    expect(onStart).not.toHaveBeenCalled();
  });

  it("resolves without playing when barge-in aborts the request", async () => {
    const { fetch } = recordingFetch((_url, init) => hangUntilAborted(init));
    const { player, clips } = recordingPlayer();
    const controller = new AbortController();
    const pending = createServerTts({ fetch, player }).speak(
      { text: "Hola", lang: "es" },
      controller.signal,
      vi.fn(),
    );
    controller.abort();
    await expect(pending).resolves.toBeUndefined();
    expect(clips).toHaveLength(0);
  });
});

describe("createServerTts failures", () => {
  it("maps a server failure to unavailable and plays nothing", async () => {
    const { fetch } = recordingFetch(() => problem(503, "speech-unavailable"));
    const { player, clips } = recordingPlayer();
    const pending = createServerTts({ fetch, player }).speak(
      { text: "Hola", lang: "es" },
      new AbortController().signal,
      vi.fn(),
    );
    expect(await reasonOf(pending)).toBe("unavailable");
    expect(clips).toHaveLength(0);
  });

  it("reports a timeout when synthesis stalls", async () => {
    const { fetch } = recordingFetch((_url, init) => hangUntilAborted(init));
    const { player } = recordingPlayer();
    const tts = createServerTts({ fetch, player, timeoutMs: 20 });
    expect(
      await reasonOf(
        tts.speak({ text: "Hola", lang: "es" }, new AbortController().signal, vi.fn()),
      ),
    ).toBe("timeout");
  });
});

type Handler = () => void;

/** Minimal HTMLAudioElement stand-in: records src, play and pause, and fires events on demand. */
class FakeAudio {
  src = "";
  plays = 0;
  pauses = 0;
  playError: Error | undefined = undefined;
  private readonly handlers = new Map<string, Handler[]>();

  addEventListener(type: string, handler: Handler): void {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), handler]);
  }

  play(): Promise<void> {
    this.plays += 1;
    return this.playError === undefined ? Promise.resolve() : Promise.reject(this.playError);
  }

  pause(): void {
    this.pauses += 1;
  }

  fire(type: string): void {
    for (const handler of this.handlers.get(type) ?? []) {
      handler();
    }
  }
}

function playerFor(audio: FakeAudio): { player: AudioPlayer; revoked: string[] } {
  const revoked: string[] = [];
  const deps: AudioPlayerDeps = {
    createElement: () => audio as unknown as HTMLAudioElement,
    createObjectUrl: () => "blob:clip",
    revokeObjectUrl: (url) => {
      revoked.push(url);
    },
  };
  return { player: createAudioElementPlayer(deps), revoked };
}

describe("createAudioElementPlayer", () => {
  it("plays the clip, reports the start, and resolves when it ends", async () => {
    const audio = new FakeAudio();
    const { player, revoked } = playerFor(audio);
    const onStart = vi.fn();
    const done = player.play(
      new Blob([new Uint8Array([1])]),
      new AbortController().signal,
      onStart,
    );
    expect(audio.src).toBe("blob:clip");
    audio.fire("playing");
    audio.fire("ended");
    await expect(done).resolves.toBeUndefined();
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(revoked).toStrictEqual(["blob:clip"]);
  });

  it("pauses and resolves when the signal aborts during playback", async () => {
    const audio = new FakeAudio();
    const { player } = playerFor(audio);
    const controller = new AbortController();
    const done = player.play(new Blob([new Uint8Array([1])]), controller.signal, vi.fn());
    controller.abort();
    await expect(done).resolves.toBeUndefined();
    expect(audio.pauses).toBe(1);
  });

  it("does not start when the signal is already aborted", async () => {
    const audio = new FakeAudio();
    const { player } = playerFor(audio);
    const controller = new AbortController();
    controller.abort();
    const onStart = vi.fn();
    await expect(
      player.play(new Blob([new Uint8Array([1])]), controller.signal, onStart),
    ).resolves.toBeUndefined();
    expect(audio.plays).toBe(0);
    expect(onStart).not.toHaveBeenCalled();
  });
});

describe("createAudioElementPlayer failures", () => {
  it("rejects as unavailable when the element fails", async () => {
    const audio = new FakeAudio();
    const { player } = playerFor(audio);
    const done = player.play(
      new Blob([new Uint8Array([1])]),
      new AbortController().signal,
      vi.fn(),
    );
    audio.fire("error");
    expect(await reasonOf(done)).toBe("unavailable");
  });

  it("rejects as denied when the browser blocks playback", async () => {
    const audio = new FakeAudio();
    audio.playError = Object.assign(new Error("blocked"), { name: "NotAllowedError" });
    const { player } = playerFor(audio);
    const done = player.play(
      new Blob([new Uint8Array([1])]),
      new AbortController().signal,
      vi.fn(),
    );
    expect(await reasonOf(done)).toBe("denied");
  });
});

describe("createLatencyReporter", () => {
  it("posts one clamped sample to /speech/latency", () => {
    const { fetch, calls } = recordingFetch(() => new Response(null, { status: 204 }));
    createLatencyReporter({ fetch }).report({ stage: "first_audio", ms: 1234.6, turnId: "t-1" });
    expect(calls[0]?.url).toBe("/api/v1/speech/latency");
    expect(JSON.parse(bodyText(calls[0]))).toStrictEqual({
      samples: [{ stage: "first_audio", ms: 1235, turnId: "t-1" }],
    });
  });

  it("omits turnId when the sample has none", () => {
    const { fetch, calls } = recordingFetch(() => new Response(null, { status: 204 }));
    createLatencyReporter({ fetch }).report({ stage: "capture", ms: 10 });
    expect(JSON.parse(bodyText(calls[0]))).toStrictEqual({
      samples: [{ stage: "capture", ms: 10 }],
    });
  });

  it("drops failures without throwing", async () => {
    const fetch: FetchLike = () => Promise.reject(new Error("offline"));
    expect(() => {
      createLatencyReporter({ fetch }).report({ stage: "stt", ms: 5 });
    }).not.toThrow();
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  });
});

describe("clampMs", () => {
  it("keeps values in the 0..600000 range the API accepts", () => {
    expect(clampMs(-5)).toBe(0);
    expect(clampMs(9_000_000)).toBe(600_000);
    expect(clampMs(Number.NaN)).toBe(0);
    expect(clampMs(42.4)).toBe(42);
  });
});

describe("reasonFor and toVoiceError", () => {
  it.each<[number, string | null, VoiceErrorReason]>([
    [429, null, "limited"],
    [504, null, "timeout"],
    [504, "speech-timeout", "timeout"],
    [422, "speech-rejected", "rejected"],
    [413, "payload-too-large", "rejected"],
    [415, "unsupported-media-type", "rejected"],
    [503, "speech-unavailable", "unavailable"],
    [500, null, "unavailable"],
  ])("maps status %i with code %s to %s", (status, code, reason) => {
    expect(reasonFor(status, code)).toBe(reason);
  });

  it("passes a VoiceError through and maps an ApiError by its status and code", () => {
    const voice = new VoiceError("denied", "blocked");
    expect(toVoiceError(voice)).toBe(voice);
    expect(
      toVoiceError(
        new ApiError(422, "/speech/transcriptions", {
          code: "speech-rejected",
          retryAfterSeconds: null,
        }),
      ).reason,
    ).toBe("rejected");
  });

  it("treats any other failure as unavailable", () => {
    expect(toVoiceError(new TypeError("Failed to fetch")).reason).toBe("unavailable");
  });
});

describe("withDeadline", () => {
  it("returns the result of a request that finishes in time", async () => {
    await expect(withDeadline(1000, () => Promise.resolve(7))).resolves.toBe(7);
  });

  it("propagates an outer abort unchanged rather than as a timeout", async () => {
    const controller = new AbortController();
    const run = (signal: AbortSignal) =>
      new Promise<never>((_resolve, reject) => {
        signal.addEventListener("abort", () => {
          reject(new Error("cancelled"));
        });
      });
    const pending = withDeadline(1000, run, controller.signal);
    controller.abort();
    await expect(pending).rejects.toThrow("cancelled");
  });
});
