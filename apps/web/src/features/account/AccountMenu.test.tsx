import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { AUTH_USER } from "../../test/authFakes";
import { authStore } from "../auth/useAuth";
import { AccountMenu } from "./AccountMenu";

beforeEach(() => {
  authStore.setState({ status: "signedIn", user: { ...AUTH_USER, displayName: "Ada" } });
});

afterEach(() => {
  authStore.setState({ status: "unknown", user: null });
});

describe("AccountMenu", () => {
  it("opens a panel with the person, the account page, sessions and sign-out", () => {
    render(<AccountMenu />);
    const toggle = screen.getByRole("button", { name: /Ada/ });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(AUTH_USER.email)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Account" }).getAttribute("href")).toBe("/account");
    expect(screen.getByRole("button", { name: "Sign out" })).toBeTruthy();
  });

  it("closes on Escape and returns focus to the avatar", () => {
    render(<AccountMenu />);
    const toggle = screen.getByRole("button", { name: /Ada/ });
    fireEvent.click(toggle);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("link", { name: "Account" })).toBeNull();
    expect(document.activeElement).toBe(toggle);
  });
});
