import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { VoiceStatus } from "./VoiceStatus";

describe("VoiceStatus", () => {
  it("names the phase in a polite live region", () => {
    render(<VoiceStatus phase="listening" hearing={false} error={null} />);
    const status = screen.getByRole("status");
    expect(status.textContent).toBe("Listening");
    expect(status.getAttribute("aria-live")).toBe("polite");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says the learner is being heard over any phase", () => {
    render(<VoiceStatus phase="speaking" hearing={true} error={null} />);
    expect(screen.getByRole("status").textContent).toBe("Hearing you");
  });

  it("shows the reason for an error as an alert", () => {
    render(<VoiceStatus phase="failed" hearing={false} error="denied" />);
    expect(screen.getByRole("status").textContent).toBe("Voice stopped");
    expect(screen.getByRole("alert").textContent).toBe(
      "Microphone access was blocked. Allow it in your browser settings.",
    );
  });
});
