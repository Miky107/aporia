import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AUTH_USER, problemResponse, stubFetch } from "../../test/authFakes";
import { jsonResponse } from "../../test/fakes";
import { LoginPage } from "./LoginPage";
import { authStore } from "./useAuth";

const EMAIL = "ana@example.test";
const PASSWORD = "correct horse battery";

beforeEach(() => {
  authStore.setState({ status: "unknown", user: null });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function fillAndSubmit(): void {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: EMAIL } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: PASSWORD } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
}

describe("LoginPage", () => {
  it("posts the credentials with the cookie and no bearer token, then signs in inline", async () => {
    const calls = stubFetch(() => jsonResponse(200, AUTH_USER));
    render(<LoginPage inline />);

    fillAndSubmit();

    await waitFor(() => {
      expect(authStore.getState()).toMatchObject({ status: "signedIn", user: AUTH_USER });
    });
    expect(calls[0]).toMatchObject({
      method: "POST",
      url: "/api/v1/auth/login",
      body: { email: EMAIL, password: PASSWORD },
    });
    expect(calls[0]?.init.credentials).toBe("include");
    expect(new Headers(calls[0]?.init.headers).has("authorization")).toBe(false);
  });

  it("shows the invalid-credentials message on a 401 and keeps the form usable", async () => {
    stubFetch(() => problemResponse(401, "unauthorized"));
    render(<LoginPage inline />);

    fillAndSubmit();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That email and password do not match an account.",
    );
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
    });
    expect(authStore.getState().status).toBe("unknown");
  });

  it("links to password recovery and to sign-up", () => {
    render(<LoginPage inline />);

    expect(screen.getByRole("link", { name: "Forgot your password?" })).toHaveAttribute(
      "href",
      "/forgot",
    );
    expect(screen.getByRole("link", { name: "Create an account" })).toHaveAttribute(
      "href",
      "/signup",
    );
  });
});

describe("LoginPage failures", () => {
  it("says the email is unverified, not that the password is wrong, and resends the link to the typed address", async () => {
    const calls = stubFetch((call) =>
      call.url.endsWith("/auth/login")
        ? problemResponse(401, "email-not-verified")
        : new Response(null, { status: 202 }),
    );
    render(<LoginPage inline />);

    fillAndSubmit();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("This email is not verified yet.");
    expect(alert).not.toHaveTextContent("do not match");
    fireEvent.click(screen.getByRole("button", { name: "Send a new verification link" }));

    expect(await screen.findByRole("status")).toHaveTextContent("a new link is on its way");
    expect(calls[1]).toMatchObject({
      method: "POST",
      url: "/api/v1/auth/email/resend",
      body: { email: EMAIL },
    });
  });

  it("offers no resend for wrong credentials", async () => {
    stubFetch(() => problemResponse(401, "invalid-credentials"));
    render(<LoginPage inline />);

    fillAndSubmit();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That email and password do not match an account.",
    );
    expect(
      screen.queryByRole("button", { name: "Send a new verification link" }),
    ).not.toBeInTheDocument();
  });
});

describe("LoginPage password field", () => {
  it("reveals the password on request and hides it again", () => {
    render(<LoginPage inline />);
    const field = screen.getByLabelText("Password");
    const toggle = screen.getByRole("button", { name: "Show password" });

    expect(field).toHaveAttribute("type", "password");
    fireEvent.click(toggle);
    expect(field).toHaveAttribute("type", "text");
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(toggle);
    expect(field).toHaveAttribute("type", "password");
  });
});
