import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Composer } from "./Composer";

function renderComposer(onSubmit = vi.fn<(text: string) => void>()): {
  readonly onSubmit: ReturnType<typeof vi.fn<(text: string) => void>>;
} {
  render(<Composer placeholder="Type here" onSubmit={onSubmit} />);
  return { onSubmit };
}

function field(): HTMLElement {
  return screen.getByRole("textbox", { name: "Message for the tutor" });
}

describe("Composer", () => {
  it("submits the trimmed text on Enter and clears the draft", async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderComposer();

    await user.type(field(), "  integrals  {Enter}");

    expect(onSubmit).toHaveBeenCalledWith("integrals");
    expect(field()).toHaveValue("");
  });

  it("submits through the send button", async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderComposer();

    await user.type(field(), "why Rome fell");
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(onSubmit).toHaveBeenCalledWith("why Rome fell");
  });

  it("ignores whitespace-only text and keeps the draft", async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderComposer();

    await user.type(field(), "   {Enter}");

    expect(onSubmit).not.toHaveBeenCalled();
    expect(field()).toHaveValue("   ");
  });

  it("shows the microphone as disabled until voice ships", () => {
    renderComposer();
    expect(screen.getByRole("button", { name: "Dictate (coming soon)" })).toBeDisabled();
  });
});
