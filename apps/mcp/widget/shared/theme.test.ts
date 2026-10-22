import { describe, expect, it } from "vitest";
import { FALLBACK, HOST_TOKEN_MAP, hostVariables, themeCss, themeOf, tokenValue } from "./theme.js";

describe("theme mapping", () => {
  it("follows the host variable with the theme fallback", () => {
    expect(tokenValue("--scene-surface", "light")).toBe("var(--color-background-primary, #ffffff)");
    expect(tokenValue("--scene-ink", "dark")).toBe("var(--color-text-primary, #e8ecef)");
  });

  it("keeps Aporia's accent and tension out of the host's hands", () => {
    expect(HOST_TOKEN_MAP["--scene-accent"]).toBeUndefined();
    expect(HOST_TOKEN_MAP["--scene-tension"]).toBeUndefined();
    expect(tokenValue("--scene-accent", "light")).toBe(FALLBACK.light["--scene-accent"]);
  });

  it("never maps to the host's success or danger colours", () => {
    const hosts = Object.values(HOST_TOKEN_MAP).join(" ");
    expect(hosts).not.toMatch(/success|danger/);
  });

  it("writes both themes and the OS fallback", () => {
    const css = themeCss();
    expect(css).toContain(':root[data-theme="dark"]');
    expect(css).toContain("prefers-color-scheme: dark");
    expect(css).toContain("--scene-accent: #3cc2ae;");
  });

  it("reads the theme from the host, else the OS", () => {
    expect(themeOf({ theme: "dark" }, false)).toBe("dark");
    expect(themeOf(undefined, true)).toBe("dark");
    expect(themeOf({}, false)).toBe("light");
  });

  it("keeps only defined host variables that a token follows", () => {
    const vars = hostVariables({
      styles: {
        variables: {
          "--color-background-primary": "#000",
          "--color-text-danger": "red",
          "--font-sans": undefined,
        } as never,
      },
    });
    expect(vars).toEqual({ "--color-background-primary": "#000" });
  });
});
