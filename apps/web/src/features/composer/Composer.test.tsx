import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Composer } from "./Composer";

function renderComposer(askFromNumber: number | null = null, answering = false) {
  const onSend = vi.fn<(text: string) => void>();
  const onCancelAsk = vi.fn<() => void>();
  render(
    <Composer
      askFromNumber={askFromNumber}
      answering={answering}
      onSend={onSend}
      onCancelAsk={onCancelAsk}
    />,
  );
  return {
    onSend,
    onCancelAsk,
    input: screen.getByRole("textbox", { name: "Message for the tutor" }),
  };
}

describe("Composer", () => {
  it("sends the trimmed message and clears the box", () => {
    const { onSend, input } = renderComposer();

    fireEvent.change(input, { target: { value: "  what is a limit?  " } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(onSend).toHaveBeenCalledWith("what is a limit?");
    expect(input).toHaveValue("");
  });

  it("does not send an empty or blank message", () => {
    const { onSend, input } = renderComposer();

    fireEvent.change(input, { target: { value: "   " } });
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onSend).not.toHaveBeenCalled();
  });

  it("sends on Enter and keeps Shift+Enter for a new line", () => {
    const { onSend, input } = renderComposer();

    fireEvent.change(input, { target: { value: "why?" } });
    fireEvent.keyDown(input, { key: "Enter", shiftKey: true });
    expect(onSend).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onSend).toHaveBeenCalledWith("why?");
  });

  it("invites an answer in the learner's own words while a question waits", () => {
    const { input } = renderComposer(null, true);

    expect(input).toHaveAttribute("placeholder", "Answer in your own words…");
  });

  it("shows the ask banner with the figure number and cancels it", () => {
    const { onCancelAsk, input } = renderComposer(2, true);

    expect(screen.getByText("Asking from Fig. 2")).toBeInTheDocument();
    expect(input).toHaveAttribute("placeholder", "Ask about Fig. 2…");
    fireEvent.click(screen.getByRole("button", { name: "Cancel asking from here" }));

    expect(onCancelAsk).toHaveBeenCalledTimes(1);
  });

  it("shows no banner for a general message", () => {
    const { input } = renderComposer(null);

    expect(screen.queryByText(/Asking from/)).not.toBeInTheDocument();
    expect(input).toHaveAttribute("placeholder", "Ask whatever you want…");
  });
});
