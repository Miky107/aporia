import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ExamplePrompts } from "./ExamplePrompts";
import { FirstUsePage } from "./FirstUsePage";

describe("FirstUsePage", () => {
  it("shows the product heading and the opening question", () => {
    render(<FirstUsePage />);

    expect(screen.getByRole("heading", { level: 1, name: "Aporia" })).toBeInTheDocument();
    expect(screen.getByText("What do you really want to understand?")).toBeInTheDocument();
  });
});

describe("ExamplePrompts", () => {
  it("offers three example prompts in a labelled list", () => {
    render(<ExamplePrompts onPick={vi.fn<(text: string) => void>()} />);

    const list = screen.getByRole("list", { name: "Examples you can say or type" });
    expect(screen.getAllByRole("button", { name: /.+/ })).toHaveLength(3);
    expect(list.querySelectorAll("li")).toHaveLength(3);
  });

  it("sends the chosen example as the message", () => {
    const onPick = vi.fn<(text: string) => void>();
    render(<ExamplePrompts onPick={onPick} />);

    fireEvent.click(screen.getByRole("button", { name: "integrals" }));

    expect(onPick).toHaveBeenCalledWith("integrals");
  });
});
