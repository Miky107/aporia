import { describe, expect, it } from "vitest";
import { cookiePolicyFor, SECURE_COOKIES } from "./cookies.js";

const NOW = new Date("2026-10-20T12:00:00Z");
const LATER = new Date(NOW.getTime() + 60_000);

describe("cookiePolicyFor", () => {
  it("uses the __Host- secure policy outside development, even for a loopback origin", () => {
    const policy = cookiePolicyFor({ development: false, webOrigin: "http://localhost:5173" });
    expect(policy).toBe(SECURE_COOKIES);
  });

  it("uses the secure policy for an https origin in development", () => {
    expect(cookiePolicyFor({ development: true, webOrigin: "https://localhost:5173" })).toBe(
      SECURE_COOKIES,
    );
  });

  it("uses the secure policy for a non-loopback http origin in development", () => {
    expect(cookiePolicyFor({ development: true, webOrigin: "http://192.168.1.10:5173" })).toBe(
      SECURE_COOKIES,
    );
  });

  it.each(["http://localhost:5173", "http://127.0.0.1:5173", "http://[::1]:5173"])(
    "drops Secure and the __Host- prefix only for plain http loopback (%s)",
    (webOrigin) => {
      const policy = cookiePolicyFor({ development: true, webOrigin });
      const line = policy.session("aps_x", LATER, NOW);
      expect(line).toBe("aporia_session=aps_x; Path=/; HttpOnly; SameSite=Lax; Max-Age=60");
      expect(policy.clear(policy.sessionName)).toBe(
        "aporia_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
      );
      expect(policy.oauthName).toBe("aporia_oauth");
    },
  );
});
