import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../env.js";
import { HttpProblem } from "../problem.js";

/** Stub identity for phase 0. Every request with a bearer token acts as this learner. */
export const STUB_USER_ID = "local-learner";

const BEARER_PATTERN = /^Bearer\s+\S+$/iu;

// TODO(auth): verify the bearer token against the account model. Phase 0 accepts any non-empty token.
export const bearerAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!BEARER_PATTERN.test(c.req.header("authorization") ?? "")) {
    throw new HttpProblem({ status: 401, code: "unauthorized", title: "Unauthorized" }, "A bearer token is required");
  }
  c.set("userId", STUB_USER_ID);
  await next();
};
