import { describe, expect, it } from "vitest";

import { ApiError } from "../session/api/http";
import { authErrorMessage, isEmailNotVerified } from "./authMessages";

describe("authErrorMessage", () => {
  it("explains a failed connection when the request never reached the API", () => {
    expect(authErrorMessage(new TypeError("Failed to fetch"))).toBe(
      "Could not reach the server. Check your connection and try again.",
    );
  });

  it("uses the generic line for an error that is not an API failure", () => {
    expect(authErrorMessage(new Error("boom"))).toBe("Something went wrong. Try again.");
  });

  it("reads a 401 as an ended session by default", () => {
    const error = new ApiError(401, "/auth/me", { code: "unauthorized", retryAfterSeconds: null });
    expect(authErrorMessage(error)).toBe("Your session has ended. Sign in again.");
  });

  it("lets the caller word a 401 as wrong credentials", () => {
    const error = new ApiError(401, "/auth/login", {
      code: "unauthorized",
      retryAfterSeconds: null,
    });
    expect(authErrorMessage(error, "auth.error.invalidCredentials")).toBe(
      "That email and password do not match an account.",
    );
  });

  it("tells the learner how long to wait when Retry-After is known", () => {
    const error = new ApiError(429, "/auth/login", { code: "rate-limited", retryAfterSeconds: 30 });
    expect(authErrorMessage(error)).toBe("Too many attempts. Try again in 30 seconds.");
  });

  it("falls back to a plain rate-limit line when no delay is given", () => {
    const error = new ApiError(429, "/auth/login", {
      code: "rate-limited",
      retryAfterSeconds: null,
    });
    expect(authErrorMessage(error)).toBe("Too many attempts. Wait a moment and try again.");
  });
});

describe("authErrorMessage by problem code", () => {
  it("asks the learner to check the fields for an unprocessable or invalid request", () => {
    const unprocessable = new ApiError(422, "/auth/signup", {
      code: "unprocessable",
      retryAfterSeconds: null,
    });
    const invalid = new ApiError(400, "/auth/signup", {
      code: "validation-failed",
      retryAfterSeconds: null,
    });
    expect(authErrorMessage(unprocessable)).toBe("Check the highlighted fields and try again.");
    expect(authErrorMessage(invalid)).toBe("Check the highlighted fields and try again.");
  });

  it("uses the status when the failure has no problem code", () => {
    expect(authErrorMessage(new ApiError(422, "/auth/signup"))).toBe(
      "Check the highlighted fields and try again.",
    );
    expect(authErrorMessage(new ApiError(500, "/auth/me"))).toBe(
      "Something went wrong. Try again.",
    );
  });

  it("words an unverified email by its problem code, never as wrong credentials", () => {
    const error = new ApiError(401, "/auth/login", {
      code: "email-not-verified",
      retryAfterSeconds: null,
    });
    expect(authErrorMessage(error, "auth.error.invalidCredentials")).toBe(
      "This email is not verified yet. Open the link we sent you, or ask for a new one.",
    );
    expect(isEmailNotVerified(error)).toBe(true);
    expect(isEmailNotVerified(new ApiError(401, "/auth/login"))).toBe(false);
  });

  it("words a spent link and a weak password by their problem codes", () => {
    const spent = new ApiError(422, "/auth/password/reset", {
      code: "invalid-token",
      retryAfterSeconds: null,
    });
    const weak = new ApiError(422, "/auth/signup", {
      code: "weak-password",
      retryAfterSeconds: null,
    });
    expect(authErrorMessage(spent)).toBe(
      "This link has expired or was already used. Request a new one.",
    );
    expect(authErrorMessage(weak)).toContain("too easy to guess");
  });
});
