import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { problemResponse, stubFetch } from "../../test/authFakes";
import { ResetPage } from "./ResetPage";

const TOKEN = "r".repeat(43);
const PASSWORD = "correct horse battery";

beforeEach(() => {
  window.history.replaceState(null, "", "/");
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("ResetPage", () => {
  it("asks for a new link and sends nothing when the address has no token", () => {
    window.history.replaceState(null, "", "/reset");
    const calls = stubFetch(() => new Response(null, { status: 204 }));
    render(<ResetPage />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "This reset link is incomplete. Request a new one.",
    );
    expect(screen.getByRole("link", { name: "Request a new link" })).toHaveAttribute(
      "href",
      "/forgot",
    );
    expect(screen.queryByRole("button", { name: "Set new password" })).not.toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it("posts the new password with the URL token and removes the token from the address bar", async () => {
    window.history.replaceState(null, "", `/reset?token=${TOKEN}`);
    const calls = stubFetch(() => new Response(null, { status: 204 }));
    render(<ResetPage />);

    expect(window.location.search).toBe("");
    fireEvent.change(screen.getByLabelText("New password"), {
      target: { value: PASSWORD },
    });
    fireEvent.click(screen.getByRole("button", { name: "Set new password" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Your password is updated. You can sign in with it now.",
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Password updated");
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
    expect(calls[0]).toMatchObject({
      method: "POST",
      url: "/api/v1/auth/password/reset",
      body: { password: PASSWORD, token: TOKEN },
    });
  });

  it("explains that the link is no longer valid when the API rejects the token", async () => {
    window.history.replaceState(null, "", `/reset?token=${TOKEN}`);
    stubFetch(() => problemResponse(422, "invalid-token"));
    render(<ResetPage />);

    fireEvent.change(screen.getByLabelText("New password"), {
      target: { value: PASSWORD },
    });
    fireEvent.click(screen.getByRole("button", { name: "Set new password" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This link has expired or was already used. Request a new one.",
    );
    expect(screen.getByRole("link", { name: "Request a new link" })).toHaveAttribute(
      "href",
      "/forgot",
    );
  });
});
