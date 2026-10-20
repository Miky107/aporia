import { describe, expect, it } from "vitest";

import { API_BASE_PATH } from "./http";
import { resolveStreamUrl, toProxiedStreamPath } from "./streamUrl";

const SESSION_PATH = "/v1/sessions/s-1/stream";

describe("toProxiedStreamPath", () => {
  it("maps the api's absolute streamUrl onto the proxy path", () => {
    expect(toProxiedStreamPath(`http://localhost:8787${SESSION_PATH}`)).toBe("/api/v1/sessions/s-1/stream");
  });

  it("drops the origin the api reported, whatever host it names", () => {
    expect(toProxiedStreamPath(`https://api.example.test${SESSION_PATH}`)).toBe("/api/v1/sessions/s-1/stream");
  });

  it("accepts a root-relative streamUrl too", () => {
    expect(toProxiedStreamPath(SESSION_PATH)).toBe("/api/v1/sessions/s-1/stream");
  });

  it("produces a path under the web API base", () => {
    expect(toProxiedStreamPath(`http://localhost:8787${SESSION_PATH}`).startsWith(`${API_BASE_PATH}/`)).toBe(true);
  });
});

describe("resolveStreamUrl", () => {
  it("returns the proxied path without a token", () => {
    expect(resolveStreamUrl(`http://localhost:8787${SESSION_PATH}`, undefined)).toBe("/api/v1/sessions/s-1/stream");
  });

  it("appends access_token when a token is configured", () => {
    expect(resolveStreamUrl(`http://localhost:8787${SESSION_PATH}`, "tok")).toBe(
      "/api/v1/sessions/s-1/stream?access_token=tok",
    );
  });
});
