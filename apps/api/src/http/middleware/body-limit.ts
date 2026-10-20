import { bodyLimit as honoBodyLimit } from "hono/body-limit";
import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../env.js";
import { HttpProblem } from "../problem.js";

/** Rejects request bodies above `maxBytes`, with or without a content-length header. */
export function bodyLimit(maxBytes: number): MiddlewareHandler<AppEnv> {
  return honoBodyLimit({
    maxSize: maxBytes,
    onError: () => {
      throw new HttpProblem(
        { status: 413, code: "payload-too-large", title: "Payload too large" },
        `The request body exceeds ${String(maxBytes)} bytes`,
      );
    },
  });
}
