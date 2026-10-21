import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { AccountMenu } from "../account/AccountMenu";
import { setApiRuntime } from "../session/api/apiRuntime";
import { AuthGate } from "./AuthGate";
import { AuthRouter } from "./AuthRouter";
import { authStore } from "./useAuth";

beforeEach(() => {
  authStore.setState({ status: "signedOut", user: null });
  setApiRuntime({ apiBaseUrl: "http://127.0.0.1:47011", token: "tok" });
});

afterEach(() => {
  setApiRuntime(null);
  authStore.setState({ status: "unknown", user: null });
});

describe("desktop runtime: no accounts", () => {
  it("routes every path, auth pages included, straight into the app", () => {
    for (const pathname of ["/", "/login", "/signup", "/account"]) {
      const { unmount } = render(<AuthRouter pathname={pathname}>app</AuthRouter>);
      expect(screen.getByText("app")).toBeVisible();
      unmount();
    }
  });

  it("the gate lets the app through without a session", () => {
    render(<AuthGate>app</AuthGate>);
    expect(screen.getByText("app")).toBeVisible();
  });

  it("the menu offers settings and no sign-out", () => {
    render(<AccountMenu />);
    fireEvent.click(screen.getByRole("button"));
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/settings");
    expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Account" })).toBeNull();
  });
});
