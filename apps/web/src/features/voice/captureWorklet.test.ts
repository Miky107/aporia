import { describe, expect, it } from "vitest";
import { captureFailure, createBrowserCapture, openBrowserCapture } from "./captureWorklet";
import { VoiceError } from "./ports";

const HANDLERS = { onFrame: () => undefined, onFail: () => undefined };

function domError(name: string): Error {
  const error = new Error(name);
  error.name = name;
  return error;
}

async function reasonOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return "resolved";
  } catch (error) {
    return error instanceof VoiceError ? error.reason : `not a VoiceError: ${String(error)}`;
  }
}

describe("captureFailure", () => {
  it("maps a refused microphone to denied", () => {
    expect(captureFailure(domError("NotAllowedError")).reason).toBe("denied");
    expect(captureFailure(domError("SecurityError")).reason).toBe("denied");
  });

  it("maps a missing, busy, or unknown device to unavailable", () => {
    expect(captureFailure(domError("NotFoundError")).reason).toBe("unavailable");
    expect(captureFailure(domError("NotReadableError")).reason).toBe("unavailable");
    expect(captureFailure("boom").reason).toBe("unavailable");
  });
});

describe("createBrowserCapture", () => {
  it("rejects with the mapped reason and never builds an audio context when the microphone is refused", async () => {
    const open = createBrowserCapture({
      getUserMedia: () => Promise.reject(domError("NotAllowedError")),
      createContext: () => {
        throw new Error("the audio context must not be created");
      },
    });
    expect(await reasonOf(open(HANDLERS))).toBe("denied");
  });
});

describe("openBrowserCapture", () => {
  it("rejects as unsupported where the media APIs are missing", async () => {
    expect(await reasonOf(openBrowserCapture(null)(HANDLERS))).toBe("unsupported");
  });
});
