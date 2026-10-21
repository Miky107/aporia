import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { useTheme } from "./theme";
import { ThemeToggle } from "./ThemeToggle";

describe("ThemeToggle", () => {
  afterEach(() => {
    useTheme.getState().setChoice("system");
  });

  it("offers system, light and dark with system checked by default", () => {
    render(<ThemeToggle />);
    expect(screen.getByRole("group", { name: "Theme" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "System" })).toHaveProperty("checked", true);
    expect(screen.getAllByRole("radio")).toHaveLength(3);
  });

  it("applies the picked scheme", () => {
    render(<ThemeToggle />);
    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(screen.getByRole("radio", { name: "Dark" })).toHaveProperty("checked", true);
  });
});
