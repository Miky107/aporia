import { fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { problemResponse, stubFetch } from "../../test/authFakes";
import { VerifyPage } from "./VerifyPage";

const TOKEN = "v".repeat(43);

beforeEach(() => {
  window.history.replaceState(null, "", "/");
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("VerifyPage", () => {
  it("spends the one-time token exactly once, even under StrictMode's double effects", async () => {
    window.history.replaceState(null, "", `/verify?token=${TOKEN}`);
    const calls = stubFetch(() => new Response(null, { status: 204 }));
    render(
      <StrictMode>
        <VerifyPage />
      </StrictMode>,
    );

    expect(
      await screen.findByText("Your email is verified. You can sign in now."),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Email confirmed");
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
    const verifications = calls.filter((call) => call.url === "/api/v1/auth/email/verify");
    expect(verifications).toHaveLength(1);
    expect(verifications[0]?.body).toEqual({ token: TOKEN });
    expect(window.location.search).toBe("");
  });

  it("shows the failure when the API rejects the token", async () => {
    window.history.replaceState(null, "", `/verify?token=${TOKEN}`);
    stubFetch(() => problemResponse(422, "unprocessable"));
    render(<VerifyPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This verification link has expired or was already used.",
    );
  });

  it("shows the incomplete-link message and calls nothing when there is no token", () => {
    window.history.replaceState(null, "", "/verify");
    const calls = stubFetch(() => new Response(null, { status: 204 }));
    render(<VerifyPage />);

    expect(screen.getByRole("alert")).toHaveTextContent("This verification link is incomplete.");
    expect(calls).toHaveLength(0);
  });
});

describe("VerifyPage states", () => {
  it("says it is checking the link while the request is in flight", () => {
    window.history.replaceState(null, "", `/verify?token=${TOKEN}`);
    vi.stubGlobal("fetch", () => new Promise<Response>(() => undefined));
    render(<VerifyPage />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Confirming your email");
    expect(screen.getByRole("status")).toHaveTextContent("One moment while we check your link.");
  });

  it("offers a fresh link for a typed address after a failed verification", async () => {
    window.history.replaceState(null, "", `/verify?token=${TOKEN}`);
    const calls = stubFetch((call) =>
      call.url.endsWith("/verify")
        ? problemResponse(422, "invalid-token")
        : new Response(null, { status: 202 }),
    );
    render(<VerifyPage />);

    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent(
      "This link has expired",
    );
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ana@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Send a new verification link" }));

    expect(await screen.findByRole("status")).toHaveTextContent("a new link is on its way");
    expect(calls[1]).toMatchObject({
      url: "/api/v1/auth/email/resend",
      body: { email: "ana@example.test" },
    });
  });
});
