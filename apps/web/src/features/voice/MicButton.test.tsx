import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { MicButton, isVoiceLive } from "./MicButton";

describe("MicButton", () => {
  it("offers to talk when voice is off and starts on click", () => {
    const onStart = vi.fn();
    const onStop = vi.fn();
    render(<MicButton phase="idle" onStart={onStart} onStop={onStop} />);
    const button = screen.getByRole("button", { name: "Talk" });
    expect(button.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(button);
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onStop).not.toHaveBeenCalled();
  });

  it("offers to stop while live and stops on click", () => {
    const onStart = vi.fn();
    const onStop = vi.fn();
    render(<MicButton phase="speaking" onStart={onStart} onStop={onStop} />);
    const button = screen.getByRole("button", { name: "Stop voice" });
    expect(button.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(button);
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(onStart).not.toHaveBeenCalled();
  });

  it("lets a failed session start again", () => {
    const onStart = vi.fn();
    render(<MicButton phase="failed" onStart={onStart} onStop={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Talk" }));
    expect(onStart).toHaveBeenCalledTimes(1);
  });
});

describe("isVoiceLive", () => {
  it("is false only for idle and failed", () => {
    expect(isVoiceLive("idle")).toBe(false);
    expect(isVoiceLive("failed")).toBe(false);
    expect(isVoiceLive("listening")).toBe(true);
    expect(isVoiceLive("transcribing")).toBe(true);
    expect(isVoiceLive("awaitingTutor")).toBe(true);
    expect(isVoiceLive("speaking")).toBe(true);
  });
});
