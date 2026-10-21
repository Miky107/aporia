import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TextField } from "./TextField";

describe("TextField", () => {
  it("shows the label above the field when asked and names the input with it", () => {
    render(<TextField label="Email" hideLabel={false} />);

    const input = screen.getByLabelText("Email");
    expect(input).toHaveClass("text-field__input");
    expect(screen.getByText("Email")).toHaveClass("text-field__label");
  });

  it("keeps a hidden label for assistive tech by default", () => {
    render(<TextField label="Search" />);

    expect(screen.getByText("Search")).toHaveClass("visually-hidden");
    expect(screen.getByLabelText("Search")).toBeInTheDocument();
  });

  it("describes the input with its hint, alongside any description passed in", () => {
    render(<TextField label="Password" hint="At least 12 characters." aria-describedby="extra" />);

    const input = screen.getByLabelText("Password");
    const hint = screen.getByText("At least 12 characters.");
    expect(input.getAttribute("aria-describedby")?.split(" ")).toEqual([hint.id, "extra"]);
  });

  it("renders a trailing control outside the label", () => {
    render(<TextField label="Password" trailing={<button type="button">Show</button>} />);

    expect(screen.getByRole("button", { name: "Show" }).closest("label")).toBeNull();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
  });
});
