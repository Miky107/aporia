import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AUTH_USER, problemResponse, stubFetch } from "../../test/authFakes";
import { PasswordSection, ProfileSection } from "./AccountSections";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ProfileSection", () => {
  it("shows the email and whether it is verified", () => {
    render(<ProfileSection user={{ ...AUTH_USER, emailVerified: false }} />);
    expect(screen.getByText(AUTH_USER.email, { exact: false })).toBeTruthy();
    expect(screen.getByText("Not verified yet")).toBeTruthy();
  });
});

describe("PasswordSection", () => {
  it("emails a reset link to the signed-in address", async () => {
    const calls = stubFetch(() => new Response(null, { status: 202 }));
    render(<PasswordSection user={AUTH_USER} />);
    fireEvent.click(screen.getByRole("button", { name: "Email me a link" }));
    expect(await screen.findByRole("status")).toBeTruthy();
    expect(calls[0]?.url).toContain("/auth/password/forgot");
    expect(calls[0]?.body).toEqual({ email: AUTH_USER.email });
  });

  it("explains a failure and keeps the button", async () => {
    stubFetch(() => problemResponse(429, "rate-limited", "30"));
    render(<PasswordSection user={AUTH_USER} />);
    fireEvent.click(screen.getByRole("button", { name: "Email me a link" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Email me a link" })).toBeTruthy();
  });
});
