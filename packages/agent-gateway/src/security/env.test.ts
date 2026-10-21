import { describe, expect, it } from "vitest";
import { buildChildEnv } from "./env";

describe("buildChildEnv", () => {
  it("keeps allowlisted variables, including proxy settings in both cases", () => {
    const env = buildChildEnv({
      PATH: "/usr/bin:/bin",
      HOME: "/Users/someone",
      LANG: "en_US.UTF-8",
      TERM: "xterm-256color",
      HTTPS_PROXY: "http://proxy.local:8080",
      https_proxy: "http://proxy.local:8080",
      NO_PROXY: "localhost",
      no_proxy: "localhost",
    });
    expect(env).toEqual({
      PATH: "/usr/bin:/bin",
      HOME: "/Users/someone",
      LANG: "en_US.UTF-8",
      TERM: "xterm-256color",
      HTTPS_PROXY: "http://proxy.local:8080",
      https_proxy: "http://proxy.local:8080",
      NO_PROXY: "localhost",
      no_proxy: "localhost",
    });
  });

  it("drops API keys, tokens and any other unlisted variable", () => {
    const env = buildChildEnv({
      PATH: "/usr/bin",
      ANTHROPIC_API_KEY: "sk-ant-secret",
      OPENAI_API_KEY: "sk-secret",
      GITHUB_TOKEN: "ghp_secret",
      AWS_SECRET_ACCESS_KEY: "aws-secret",
      SSH_AUTH_SOCK: "/tmp/agent.sock",
      CUSTOM_FLAG: "1",
    });
    expect(Object.keys(env)).toEqual(["PATH"]);
  });

  it("omits allowlisted keys that are not set in the source", () => {
    const env = buildChildEnv({ PATH: "/bin" });
    expect(Object.keys(env)).toEqual(["PATH"]);
  });
});
