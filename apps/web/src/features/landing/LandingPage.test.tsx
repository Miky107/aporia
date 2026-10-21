import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { LandingPage } from "./LandingPage";

describe("LandingPage", () => {
  it("names what Aporia is in one heading", () => {
    render(<LandingPage />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Understand it well enough to explain it." }),
    ).toBeTruthy();
  });

  it("offers both ways in from the bar and the page", () => {
    render(<LandingPage />);
    const signUps = screen.getAllByRole("link", { name: "Create an account" });
    const signIns = screen.getAllByRole("link", { name: "Sign in" });
    expect(signUps.length).toBeGreaterThan(1);
    expect(signIns.length).toBeGreaterThan(1);
    for (const link of signUps) expect(link.getAttribute("href")).toBe("/signup");
    for (const link of signIns) expect(link.getAttribute("href")).toBe("/login");
  });

  it("walks through a conversation in four steps", () => {
    render(<LandingPage />);
    const how = screen.getByRole("region", { name: "How a conversation goes" });
    expect(within(how).getAllByRole("listitem")).toHaveLength(4);
  });
});
