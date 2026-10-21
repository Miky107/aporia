import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AUTH_USER } from "../../test/authFakes";
import { authStore } from "./useAuth";
import { AuthRouter, normalizePath } from "./AuthRouter";

vi.mock("./authApi", async () => ({
  ...(await vi.importActual<Record<string, unknown>>("./authApi")),
  listSessions: () => Promise.resolve([]),
  listPersonalTokens: () => Promise.resolve([]),
}));

function signIn(): void {
  authStore.setState({ status: "signedIn", user: AUTH_USER });
}

describe("AuthRouter", () => {
  beforeEach(() => {
    authStore.setState({ status: "signedOut", user: null });
  });

  it("normalizes trailing slashes", () => {
    expect(normalizePath("/login/")).toBe("/login");
    expect(normalizePath("/")).toBe("/");
  });

  it("renders public pages without the gate", () => {
    render(<AuthRouter pathname="/signup">app</AuthRouter>);
    expect(screen.queryByText("app")).toBeNull();
    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
  });

  it("shows the sign-in form instead of the app when signed out", () => {
    render(<AuthRouter pathname="/">app</AuthRouter>);
    expect(screen.queryByText("app")).toBeNull();
    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
  });

  it("shows the landing page at the home path when signed out", () => {
    render(
      <AuthRouter pathname="/" landing={<p>landing</p>}>
        app
      </AuthRouter>,
    );
    expect(screen.getByText("landing")).toBeTruthy();
    expect(screen.queryByText("app")).toBeNull();
  });

  it("keeps the sign-in form on other protected paths", () => {
    render(
      <AuthRouter pathname="/library" landing={<p>landing</p>}>
        app
      </AuthRouter>,
    );
    expect(screen.queryByText("landing")).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Sign in" })).toBeTruthy();
  });

  it("skips the landing page when signed in", () => {
    signIn();
    render(
      <AuthRouter pathname="/" landing={<p>landing</p>}>
        app
      </AuthRouter>,
    );
    expect(screen.getByText("app")).toBeTruthy();
    expect(screen.queryByText("landing")).toBeNull();
  });

  it("renders the app when signed in", () => {
    signIn();
    render(<AuthRouter pathname="/">app</AuthRouter>);
    expect(screen.getByText("app")).toBeTruthy();
  });

  it("renders the sessions page behind the gate", () => {
    signIn();
    render(<AuthRouter pathname="/sessions">app</AuthRouter>);
    expect(screen.queryByText("app")).toBeNull();
  });
});
