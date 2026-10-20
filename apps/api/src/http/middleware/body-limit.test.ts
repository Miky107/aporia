import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import type { AppEnv } from "../env.js";
import { bodyLimit } from "./body-limit.js";
import { registerErrorHandling } from "./errors.js";

function buildApp(): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  registerErrorHandling(app, { debug() {}, info() {}, warn() {}, error() {} });
  app.use("*", bodyLimit(10));
  app.post("/echo", async (c) => c.text(await c.req.text()));
  return app;
}

function chunkedBody(size: number): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(size).fill(97));
      controller.close();
    },
  });
}

describe("bodyLimit", () => {
  it("lets a body under the limit through", async () => {
    const res = await buildApp().request("/echo", { method: "POST", body: "hello" });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("hello");
  });

  it("answers 413 when content-length is over the limit", async () => {
    const res = await buildApp().request("/echo", { method: "POST", body: "x".repeat(50) });
    expect(res.status).toBe(413);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
  });

  it("answers 413 for a streamed body without content-length", async () => {
    const req = new Request("http://localhost/echo", {
      method: "POST",
      body: chunkedBody(50),
      duplex: "half",
    } as RequestInit);
    const res = await buildApp().request(req);
    expect(res.status).toBe(413);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    const body = (await res.json()) as { type: string };
    expect(body.type).toMatch(/\/payload-too-large$/u);
  });
});
