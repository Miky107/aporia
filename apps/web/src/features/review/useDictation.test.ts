import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { ListenerEvent, SpeechToText, VoiceListener } from "../voice/ports";
import { appendText } from "./ReviewFocus";
import { useDictation } from "./useDictation";
import type { Dictation } from "./useDictation";

function fakePorts(
  transcribe: SpeechToText["transcribe"] = () =>
    Promise.resolve({ text: "from audio", language: "en" }),
) {
  let emit: (event: ListenerEvent) => void = () => undefined;
  const stop = vi.fn();
  const listener: VoiceListener = {
    start: (_lang, handler) => {
      emit = handler;
      return { stop, setPlaying: () => undefined };
    },
  };
  return {
    createPorts: () => Promise.resolve({ listener, stt: { transcribe } }),
    emit: (event: ListenerEvent) => {
      emit(event);
    },
    stop,
  };
}

/** Renders the hook, toggles it on and waits until it listens. */
async function startListening(
  ports: ReturnType<typeof fakePorts>,
  onText: (text: string) => void = vi.fn(),
): Promise<{ readonly current: Dictation }> {
  const { result } = renderHook(() =>
    useDictation({ lang: "en", onText, createPorts: ports.createPorts }),
  );
  act(() => {
    result.current.toggle();
  });
  await waitFor(() => {
    expect(result.current.state).toBe("listening");
  });
  return result;
}

describe("useDictation", () => {
  it("hands a browser transcript to the field and stops listening", async () => {
    const ports = fakePorts();
    const onText = vi.fn();
    const result = await startListening(ports, onText);
    act(() => {
      ports.emit({ type: "TRANSCRIPT", text: "the area" });
    });
    expect(onText).toHaveBeenCalledWith("the area");
    expect(ports.stop).toHaveBeenCalled();
    expect(result.current.state).toBe("idle");
  });

  it("sends captured audio to the server and hands back its text", async () => {
    const ports = fakePorts();
    const onText = vi.fn();
    const result = await startListening(ports, onText);
    act(() => {
      ports.emit({ type: "AUDIO", audio: new Uint8Array(4), captureMs: 10 });
    });
    expect(result.current.state).toBe("transcribing");
    await waitFor(() => {
      expect(onText).toHaveBeenCalledWith("from audio");
    });
    expect(result.current.state).toBe("idle");
  });

  it("reports a listener failure by reason", async () => {
    const ports = fakePorts();
    const result = await startListening(ports);
    act(() => {
      ports.emit({ type: "LISTENER_FAILED", reason: "denied" });
    });
    expect(result.current.error).toBe("denied");
    expect(result.current.state).toBe("idle");
  });

  it("stops on a second toggle", async () => {
    const ports = fakePorts();
    const result = await startListening(ports);
    act(() => {
      result.current.toggle();
    });
    expect(ports.stop).toHaveBeenCalled();
    expect(result.current.state).toBe("idle");
  });
});

describe("appendText", () => {
  it("joins dictated text to what is typed with one space", () => {
    expect(appendText("", " hello ")).toBe("hello");
    expect(appendText("one ", "two")).toBe("one two");
    expect(appendText("one", "  ")).toBe("one");
  });
});
