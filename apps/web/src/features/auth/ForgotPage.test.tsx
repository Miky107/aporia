import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { stubFetch } from "../../test/authFakes";
import { ForgotPage } from "./ForgotPage";

const EMAIL = "ana@example.test";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ForgotPage", () => {
  it("posts the email and shows the same neutral confirmation whether or not the account exists", async () => {
    const calls = stubFetch(() => new Response(null, { status: 202 }));
    render(<ForgotPage />);

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: EMAIL } });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "If an account exists for that email, a reset link is on its way.",
    );
    expect(calls[0]).toMatchObject({
      method: "POST",
      url: "/api/v1/auth/password/forgot",
      body: { email: EMAIL },
    });
  });
});
