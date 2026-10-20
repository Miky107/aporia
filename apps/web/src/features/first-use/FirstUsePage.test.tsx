import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { FirstUsePage } from "./FirstUsePage";

describe("FirstUsePage", () => {
  it("shows the product name as the page heading", () => {
    render(<FirstUsePage onSubmit={vi.fn<(text: string) => void>()} status="idle" />);
    expect(screen.getByRole("heading", { level: 1, name: "Aporia" })).toBeInTheDocument();
  });

  it("lists the examples as plain text, without buttons", () => {
    render(<FirstUsePage onSubmit={vi.fn<(text: string) => void>()} status="idle" />);
    const examples = screen.getByRole("list", { name: "Examples you can say or type" });

    expect(within(examples).getAllByRole("listitem")).toHaveLength(3);
    expect(within(examples).queryAllByRole("button")).toHaveLength(0);
  });

  it("sends the first message through onSubmit", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(text: string) => void>();
    render(<FirstUsePage onSubmit={onSubmit} status="idle" />);

    await user.type(screen.getByRole("textbox", { name: "Message for the tutor" }), "integrals{Enter}");

    expect(onSubmit).toHaveBeenCalledWith("integrals");
  });

  it("shows an alert only when the last submit failed", () => {
    const { rerender } = render(
      <FirstUsePage onSubmit={vi.fn<(text: string) => void>()} status="idle" />,
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    rerender(<FirstUsePage onSubmit={vi.fn<(text: string) => void>()} status="error" />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your message could not be sent. Please try again.",
    );
  });
});
