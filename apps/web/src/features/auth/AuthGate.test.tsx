import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AUTH_USER, problemResponse, stubFetch } from "../../test/authFakes";
import { jsonResponse } from "../../test/fakes";
import { AuthGate } from "./AuthGate";
import { authStore } from "./useAuth";

beforeEach(() => {
  authStore.setState({ status: "unknown", user: null });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AuthGate", () => {
  it("shows only the checking line until the session check answers", async () => {
    stubFetch(() => jsonResponse(200, AUTH_USER));
    render(
      <AuthGate>
        <p>Protected content</p>
      </AuthGate>,
    );

    expect(screen.getByRole("status")).toHaveTextContent("Checking your session...");
    expect(screen.queryByText("Protected content")).not.toBeInTheDocument();
    expect(await screen.findByText("Protected content")).toBeInTheDocument();
  });

  it("renders the sign-in form in place of the children when signed out", async () => {
    const calls = stubFetch(() => problemResponse(401, "unauthorized"));
    render(
      <AuthGate>
        <p>Protected content</p>
      </AuthGate>,
    );

    expect(await screen.findByRole("heading", { level: 1, name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByText("Protected content")).not.toBeInTheDocument();
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ method: "GET", url: "/api/v1/auth/me" });
  });

  it("renders the children straight away when already signed in", () => {
    authStore.setState({ status: "signedIn", user: AUTH_USER });
    const calls = stubFetch(() => jsonResponse(200, AUTH_USER));
    render(
      <AuthGate>
        <p>Protected content</p>
      </AuthGate>,
    );

    expect(screen.getByText("Protected content")).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });
});
