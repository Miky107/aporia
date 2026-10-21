import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AUTH_SESSION, PERSONAL_TOKEN, stubFetch } from "../../test/authFakes";
import type { StubCall } from "../../test/authFakes";
import { jsonResponse } from "../../test/fakes";
import type { AuthPersonalToken, AuthSession } from "./authApi";
import { SessionsPage } from "./SessionsPage";

const SECRET = `apt_${"s".repeat(43)}`;
const OTHER_SESSION: AuthSession = {
  ...AUTH_SESSION,
  id: "1b2c3d4e-5f60-4718-8293-a4b5c6d7e8f9",
  current: false,
};

interface Backend {
  sessions: AuthSession[];
  tokens: AuthPersonalToken[];
}

/** A small in-memory stand-in for the auth routes the page calls, so the list reloads see the writes. */
function backendFor(state: Backend): (call: StubCall) => Response {
  return ({ method, url }) => {
    const path = url.replace("/api/v1", "");
    return path.startsWith("/auth/sessions")
      ? sessionsRoute(state, method)
      : tokensRoute(state, method, path);
  };
}

function sessionsRoute(state: Backend, method: string): Response {
  if (method === "DELETE") {
    state.sessions = state.sessions.filter((session) => session.current);
    return new Response(null, { status: 204 });
  }
  return jsonResponse(200, state.sessions);
}

function tokensRoute(state: Backend, method: string, path: string): Response {
  if (method === "POST") {
    state.tokens = [PERSONAL_TOKEN];
    return jsonResponse(201, { record: PERSONAL_TOKEN, token: SECRET });
  }
  if (method === "DELETE" && path.startsWith("/auth/tokens?id=")) {
    state.tokens = [];
    return new Response(null, { status: 204 });
  }
  return jsonResponse(200, state.tokens);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("SessionsPage", () => {
  it("labels this browser and the other browsers", async () => {
    stubFetch(backendFor({ sessions: [AUTH_SESSION, OTHER_SESSION], tokens: [] }));
    render(<SessionsPage />);

    expect(await screen.findByText("This browser")).toBeInTheDocument();
    expect(screen.getByText("Another browser")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign out other sessions" })).toBeEnabled();
  });

  it("disables sign-out-others when this browser is the only session", async () => {
    stubFetch(backendFor({ sessions: [AUTH_SESSION], tokens: [] }));
    render(<SessionsPage />);

    expect(await screen.findByText("There are no other sessions to sign out.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign out other sessions" })).toBeDisabled();
  });

  it("signs out the other sessions with DELETE /auth/sessions and reloads the list", async () => {
    const calls = stubFetch(backendFor({ sessions: [AUTH_SESSION, OTHER_SESSION], tokens: [] }));
    render(<SessionsPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Sign out other sessions" }));
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Sign them out" }));

    expect(await screen.findByText("Other sessions were signed out.")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Sign out other sessions" })).toBeDisabled();
    });
    expect(calls.find((call) => call.method === "DELETE")).toMatchObject({
      url: "/api/v1/auth/sessions",
    });
  });

  it("keeps the other sessions when the confirmation is cancelled", async () => {
    const calls = stubFetch(backendFor({ sessions: [AUTH_SESSION, OTHER_SESSION], tokens: [] }));
    render(<SessionsPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Sign out other sessions" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep them" }));

    expect(screen.getByRole("button", { name: "Sign out other sessions" })).toBeEnabled();
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);
  });
});

describe("SessionsPage personal tokens", () => {
  it("shows a new personal token secret once and hides it when dismissed", async () => {
    stubFetch(backendFor({ sessions: [AUTH_SESSION], tokens: [] }));
    render(<SessionsPage />);

    fireEvent.change(await screen.findByLabelText("Token name"), { target: { value: "ci" } });
    fireEvent.click(screen.getByRole("button", { name: "Create token" }));

    expect(await screen.findByText(SECRET)).toBeInTheDocument();
    expect(
      screen.getByText("Copy this token now. It will not be shown again."),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByText(SECRET)).not.toBeInTheDocument();
  });

  it("revokes a personal token by its id only after confirming", async () => {
    const calls = stubFetch(backendFor({ sessions: [AUTH_SESSION], tokens: [PERSONAL_TOKEN] }));
    render(<SessionsPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Revoke ci" }));
    expect(calls.find((call) => call.method === "DELETE")).toBeUndefined();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Revoke ci" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, revoke" }));

    expect(await screen.findByText("Token revoked.")).toBeInTheDocument();
    expect(calls.find((call) => call.method === "DELETE")).toMatchObject({
      url: `/api/v1/auth/tokens?id=${PERSONAL_TOKEN.id}`,
    });
  });
});
