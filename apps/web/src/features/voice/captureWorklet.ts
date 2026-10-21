// Browser microphone capture (SPEC-16, ADR-022). This is the browser implementation of the
// OpenCapture port used by micCapture.ts: getUserMedia (mono, echo cancellation and noise
// suppression on), an AudioContext, and an AudioWorklet that posts each input block back with
// its clock time. The worklet feeds a zero-gain sink, because some browsers do not pull a graph
// that ends at the worklet, and the sink keeps the microphone out of the speakers. Only the
// permission and error mapping is unit-tested; the audio graph is checked by hand in a browser.
import type { CaptureHandlers, CaptureSession, OpenCapture } from "./micCapture";
import { VoiceError } from "./ports";

const WORKLET_NAME = "aporia-capture";

/** Runs in the AudioWorkletGlobalScope: copies each input block and posts it with its clock time. */
const WORKLET_SOURCE = `
class CaptureProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel && channel.length > 0) {
      const copy = channel.slice(0);
      this.port.postMessage({ at: currentTime * 1000, samples: copy }, [copy.buffer]);
    }
    return true;
  }
}
registerProcessor("${WORKLET_NAME}", CaptureProcessor);
`;

interface WorkletBlock {
  readonly at: number;
  readonly samples: Float32Array;
}

export interface BrowserCaptureDeps {
  readonly getUserMedia: (constraints: MediaStreamConstraints) => Promise<MediaStream>;
  readonly createContext: () => AudioContext;
}

function nameOf(error: unknown): string | undefined {
  return typeof error === "object" &&
    error !== null &&
    "name" in error &&
    typeof error.name === "string"
    ? error.name
    : undefined;
}

/** NotAllowedError and SecurityError mean the learner or the page refused the microphone. */
export function captureFailure(error: unknown): VoiceError {
  const name = nameOf(error);
  if (name === "NotAllowedError" || name === "SecurityError") {
    return new VoiceError("denied", "microphone access was blocked");
  }
  return new VoiceError("unavailable", "microphone could not be opened");
}

async function startGraph(
  context: AudioContext,
  stream: MediaStream,
  handlers: CaptureHandlers,
): Promise<CaptureSession> {
  const url = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: "text/javascript" }));
  try {
    await context.audioWorklet.addModule(url);
  } finally {
    URL.revokeObjectURL(url);
  }
  const source = context.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(context, WORKLET_NAME);
  const sink = context.createGain();
  sink.gain.value = 0;
  node.port.onmessage = (event: MessageEvent<WorkletBlock>) => {
    handlers.onFrame({
      at: event.data.at,
      sampleRate: context.sampleRate,
      samples: event.data.samples,
    });
  };
  source.connect(node).connect(sink).connect(context.destination);
  // A device unplugged or revoked mid-session ends its track; the listener reports it as a failure.
  for (const track of stream.getAudioTracks()) {
    track.addEventListener("ended", () => {
      handlers.onFail("unavailable");
    });
  }
  return {
    stop() {
      node.port.onmessage = null;
      source.disconnect();
      node.disconnect();
      sink.disconnect();
      for (const track of stream.getTracks()) {
        track.stop();
      }
      context.close().catch(() => undefined);
    },
  };
}

/** The OpenCapture implementation over injected media deps (the browser's by default in openBrowserCapture). */
export function createBrowserCapture(deps: BrowserCaptureDeps): OpenCapture {
  return async (handlers) => {
    let stream: MediaStream;
    try {
      stream = await deps.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
      });
    } catch (error) {
      throw captureFailure(error);
    }
    const context = deps.createContext();
    try {
      return await startGraph(context, stream, handlers);
    } catch (error) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      context.close().catch(() => undefined);
      throw captureFailure(error);
    }
  };
}

/** The browser's microphone and audio APIs, or null when any of them is missing. */
export function browserCaptureDeps(): BrowserCaptureDeps | null {
  const media: Partial<MediaDevices> | undefined =
    typeof navigator === "undefined" ? undefined : navigator.mediaDevices;
  if (
    media?.getUserMedia === undefined ||
    typeof AudioWorkletNode === "undefined" ||
    typeof AudioContext === "undefined"
  ) {
    return null;
  }
  return {
    getUserMedia: (constraints) => navigator.mediaDevices.getUserMedia(constraints),
    createContext: () => new AudioContext(),
  };
}

/** The microphone as an OpenCapture. Rejects with "unsupported" when the browser lacks the APIs. */
export function openBrowserCapture(
  deps: BrowserCaptureDeps | null = browserCaptureDeps(),
): OpenCapture {
  if (deps === null) {
    return () =>
      Promise.reject(new VoiceError("unsupported", "microphone capture is not available"));
  }
  return createBrowserCapture(deps);
}
