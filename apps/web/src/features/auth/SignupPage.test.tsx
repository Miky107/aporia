import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { problemResponse, stubFetch } from "../../test/authFakes";
import { SignupPage } from "./SignupPage";

const EMAIL = "ana@example.test";
const PASSWORD = "correct horse battery";

afterEach(() => {
  vi.unstubAllGlobals();
});

function fill(fields: { name?: string; email: string; password: string }): void {
  if (fields.name !== undefined) {
    fireEvent.change(screen.getByLabelText("Name (optional)"), { target: { value: fields.name } });
  }
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: fields.email } });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: fields.password },
  });
}

function submit(): void {
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
}

describe("SignupPage", () => {
  it("posts the account without a display name when the name is blank, then confirms by email", async () => {
    const calls = stubFetch(() => new Response(null, { status: 202 }));
    render(<SignupPage />);

    fill({ name: "   ", email: EMAIL, password: PASSWORD });
    submit();

    expect(await screen.findByRole("status")).toHaveTextContent(
      `We sent a link to ${EMAIL}. Open it to confirm your address, then sign in.`,
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Check your email");
    expect(
      screen.getByRole("button", { name: "Send a new verification link" }),
    ).toBeInTheDocument();
    expect(calls[0]).toMatchObject({ method: "POST", url: "/api/v1/auth/signup" });
    expect(calls[0]?.body).toEqual({ email: EMAIL, password: PASSWORD });
    expect(calls[0]?.init.credentials).toBe("include");
  });

  it("sends the trimmed display name when one is given", async () => {
    const calls = stubFetch(() => new Response(null, { status: 202 }));
    render(<SignupPage />);

    fill({ name: "  Ana  ", email: EMAIL, password: PASSWORD });
    submit();

    expect(await screen.findByRole("status")).toBeInTheDocument();
    expect(calls[0]?.body).toEqual({ displayName: "Ana", email: EMAIL, password: PASSWORD });
  });

  it("marks the password field with the 12-character minimum", () => {
    render(<SignupPage />);

    expect(screen.getByLabelText("Password")).toHaveAttribute("minlength", "12");
  });

  it("explains a rate limit with the wait in seconds", async () => {
    stubFetch(() => problemResponse(429, "rate-limited", "30"));
    render(<SignupPage />);

    fill({ email: EMAIL, password: PASSWORD });
    submit();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many attempts. Try again in 30 seconds.",
    );
  });
});
