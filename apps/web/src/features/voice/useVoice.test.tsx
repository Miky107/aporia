import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { AudioBytes, ListenerEvent, SpeechToText, TextToSpeech, VoiceListener } from "./ports";
import { useVoice } from "./useVoice";
import type { VoicePorts } from "./voiceMachine";

const AUDIO: AudioBytes = new Uint8Array(new ArrayBuffer(4));

interface Rig {
  emit: (event: ListenerEvent) => void;
  stops: number;
}

/** Ports whose listener the test drives through `rig.emit`. */
function fakePorts(): { ports: VoicePorts; rig: Rig } {
  const rig: Rig = {
    emit: (): void => undefined,
    stops: 0,
  };
  const listener: VoiceListener = {
    start: (_lang, emit) => {
      rig.emit = emit;
      return {
        stop: () => {
          rig.stops += 1;
        },
        setPlaying: () => undefined,
      };
    },
  };
  const stt: SpeechToText = { transcribe: () => Promise.resolve({ text: "hola", language: "es" }) };
  const tts: TextToSpeech = { speak: () => Promise.resolve() };
  return { ports: { listener, stt, tts }, rig };
}

describe("useVoice turns", () => {
  it("listens after start and hands a finished utterance to onTurn", async () => {
    const { ports, rig } = fakePorts();
    const onTurn = vi.fn();
    const { result } = renderHook(() => useVoice({ lang: "es", ports, onTurn }));
    expect(result.current.phase).toBe("idle");

    act(() => {
      result.current.start();
    });
    expect(result.current.phase).toBe("listening");

    act(() => {
      rig.emit({ type: "AUDIO", audio: AUDIO, captureMs: 700 });
    });
    await waitFor(() => {
      expect(onTurn).toHaveBeenCalledWith({
        type: "turn",
        text: "hola",
        lang: "es",
        interrupted: false,
      });
    });
    expect(result.current.phase).toBe("awaitingTutor");
  });
});

describe("useVoice lifecycle", () => {
  it("stops the listener when the component unmounts", () => {
    const { ports, rig } = fakePorts();
    const { result, unmount } = renderHook(() =>
      useVoice({ lang: "es", ports, onTurn: () => undefined }),
    );
    act(() => {
      result.current.start();
    });
    unmount();
    expect(rig.stops).toBe(1);
  });

  it("reports a listener failure as the error and the failed phase", () => {
    const { ports, rig } = fakePorts();
    const { result } = renderHook(() => useVoice({ lang: "es", ports, onTurn: () => undefined }));
    act(() => {
      result.current.start();
    });
    act(() => {
      rig.emit({ type: "LISTENER_FAILED", reason: "unsupported" });
    });
    expect(result.current.phase).toBe("failed");
    expect(result.current.error).toBe("unsupported");
  });
});
