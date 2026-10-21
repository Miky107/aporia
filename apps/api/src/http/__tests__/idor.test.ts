// IDOR regression for owner-scoped routes: a learner who does not own a resource gets 404 and no owner content, and the
// owner gets 2xx for the same request. The routes come from the mounted app's route table at runtime, so a new route is
// covered without editing this file:
//   - a principal route whose path has a parameter needs an IDOR_FIXTURES entry (keyed by operationId);
//   - a parameterized route that answers without a principal needs a PUBLIC_ROUTE_ALLOWLIST entry with a reason;
//   - a principal route that addresses no owned resource (a provider sign-in) needs an OWNERLESS_ROUTE_ALLOWLIST entry.
import type { Hono } from "hono";
import { OPERATIONS } from "@aporia/core/generated";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { silentLogger } from "../../adapters/logging/silent-logger.js";
import { systemClock } from "../../adapters/system/clock.js";
import { uuidGenerator } from "../../adapters/system/ids.js";
import { createMemoryPersistence } from "../../infrastructure/memory/persistence.js";
import { createTestApp, TEST_WEB_ORIGIN, type TestApp } from "../../test-support/app.js";
import { authorizationFor, bodyOf, sendJson } from "../../test-support/http.js";
import {
  OWNERLESS_ROUTE_ALLOWLIST,
  PUBLIC_ROUTE_ALLOWLIST,
} from "../../test-support/idor-allowlists.js";
import {
  HAND_WRITTEN_OPERATIONS,
  IDOR_FIXTURES,
  seedMoment,
  seedOwnedThread,
  type IdorFixture,
  type IdorSeed,
  type IdorWorld,
} from "../../test-support/idor-fixtures.js";
import { postTurn, utteranceBody } from "../../test-support/scenario.js";
import { OWNER_LEARNER, TEST_PASSWORD, tokenFor } from "../../test-support/tokens.js";
import { SESSION_COOKIE } from "../cookies.js";
import type { AppEnv } from "../env.js";

const FOREIGN_LEARNER = "learner-2";
const PLACEHOLDER_ID = "00000000-0000-4000-8000-000000000001";
const HTTP_METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"]);
const OPERATION_BY_KEY = new Map<string, string>(
  Object.entries(OPERATIONS).map(
    ([operationId, info]) => [`${info.method.toUpperCase()} ${info.path}`, operationId] as const,
  ),
);

type PathValues = Partial<Record<string, string>>;

interface MountedRoute {
  readonly method: string;
  /** The path as Hono mounts it, e.g. `/v1/threads/:threadId`. */
  readonly honoPath: string;
  /** "METHOD /template" without the /v1 prefix: the form the operation catalog uses. */
  readonly key: string;
  readonly operationId: string | undefined;
  readonly params: readonly string[];
}

type World = IdorWorld & { readonly root: TestApp["root"] };

interface Reply {
  readonly status: number;
  readonly text: string;
}

const roots: TestApp[] = [];
const discovery = createTestApp();

afterEach(async () => {
  await Promise.all(roots.splice(0).map((testApp) => testApp.root.shutdown()));
});

afterAll(() => discovery.root.shutdown());

/** A composed app on fresh memory persistence, shared with the test so it can seed moments the runtime cannot produce. */
function freshWorld(): World {
  const persistence = createMemoryPersistence({
    clock: systemClock,
    ids: uuidGenerator,
    logger: silentLogger,
  });
  const testApp = createTestApp({ persistence });
  roots.push(testApp);
  const { app, root } = testApp;
  return { app, persistence, jobs: root.jobs, auth: root.auth, exports: root.exports, root };
}

function toTemplate(honoPath: string): string {
  return honoPath.replace(/^\/v1(?=\/)/u, "").replace(/:(\w+)/gu, "{$1}");
}

function paramsOf(honoPath: string): readonly string[] {
  return [...honoPath.matchAll(/:(\w+)/gu)].map((match) => match[1] ?? "");
}

function fillPath(honoPath: string, values: PathValues): string {
  return honoPath.replace(/:(\w+)/gu, (_whole, name: string) =>
    encodeURIComponent(values[name] ?? PLACEHOLDER_ID),
  );
}

/** Every mounted HTTP route, one entry per method and path, read from the app's route table. */
function mountedRoutes(app: Hono<AppEnv>): readonly MountedRoute[] {
  const routes = new Map<string, MountedRoute>();
  for (const route of app.routes) {
    if (!HTTP_METHODS.has(route.method)) continue;
    const key = `${route.method} ${toTemplate(route.path)}`;
    const operationId = OPERATION_BY_KEY.get(key) ?? HAND_WRITTEN_OPERATIONS[key];
    routes.set(key, {
      method: route.method,
      honoPath: route.path,
      key,
      operationId,
      params: paramsOf(route.path),
    });
  }
  return [...routes.values()];
}

/** A principal route rejects an anonymous caller with 401 before it reads the path, so that reply marks the access rule. */
async function answersWithoutPrincipal(app: Hono<AppEnv>, route: MountedRoute): Promise<boolean> {
  const response = await app.request(fillPath(route.honoPath, {}), {
    method: route.method,
    headers: { origin: TEST_WEB_ORIGIN },
  });
  await response.body?.cancel();
  return response.status !== 401;
}

/** The fixture for a principal route. A missing one fails with the route's operationId, so the gap is named. */
function fixtureFor(route: MountedRoute): IdorFixture {
  const fixture = route.operationId === undefined ? undefined : IDOR_FIXTURES[route.operationId];
  if (fixture === undefined)
    throw new Error(
      `no IDOR fixture for ${route.operationId ?? "unregistered route"} (${route.key})`,
    );
  return fixture;
}

/** One request to send: the route, its seeded path values and body, and whether it is an SSE stream. */
interface Probe {
  readonly route: MountedRoute;
  readonly seed: IdorSeed;
  readonly streaming: boolean;
  readonly session: boolean;
}

/** The request path: the route with its seeded path values, and the seeded query string when the fixture has one. */
function pathFor(route: MountedRoute, seed: IdorSeed): string {
  const path = fillPath(route.honoPath, seed.params);
  return seed.query === undefined ? path : `${path}?${new URLSearchParams(seed.query).toString()}`;
}

/** Sends the probe as `learner`. A body that is not read in full (an SSE stream, a bundle download) is read for its status only. */
async function sendAs(world: IdorWorld, probe: Probe, learner: string): Promise<Reply> {
  const { route, seed, streaming } = probe;
  const path = pathFor(route, seed);
  if (!streaming) {
    // A session-only route is refused a token before its owner check, so it is probed with the learner's browser session.
    const call = probe.session
      ? {
          method: route.method,
          path,
          body: seed.body,
          anonymous: true,
          headers: { cookie: await sessionCookieFor(world, learner), origin: TEST_WEB_ORIGIN },
        }
      : { method: route.method, path, body: seed.body, as: learner };
    const result = await sendJson(world.app, call);
    return { status: result.status, text: JSON.stringify(result.body ?? null) };
  }
  const authorization = await authorizationFor(world.app, { as: learner });
  const response = await world.app.request(path, {
    method: route.method,
    headers: authorization === undefined ? {} : { authorization },
  });
  const text = response.ok ? "" : await response.text();
  if (response.ok) await response.body?.cancel();
  return { status: response.status, text };
}

function assertPublicRoute(route: MountedRoute): void {
  const allowed =
    route.operationId !== undefined && PUBLIC_ROUTE_ALLOWLIST[route.operationId] !== undefined;
  expect(
    allowed,
    `${route.key} answers without a principal and has a path parameter: add its operationId to PUBLIC_ROUTE_ALLOWLIST with a reason`,
  ).toBe(true);
}

/** A principal route that addresses no owned resource, so the foreign-learner 404 does not apply to it. */
function isOwnerless(route: MountedRoute): boolean {
  return (
    route.operationId !== undefined && OWNERLESS_ROUTE_ALLOWLIST[route.operationId] !== undefined
  );
}

async function assertRoute(route: MountedRoute): Promise<void> {
  const world = freshWorld();
  if (await answersWithoutPrincipal(world.app, route)) {
    assertPublicRoute(route);
    return;
  }
  if (isOwnerless(route)) return;
  const fixture = fixtureFor(route);
  const seed = await fixture.seed(world);
  const probe: Probe = {
    route,
    seed,
    streaming: fixture.streaming === true,
    session: fixture.session === true,
  };
  const foreign = await sendAs(world, probe, FOREIGN_LEARNER);
  expect(foreign.status, `${route.key} as a foreign learner`).toBe(404);
  for (const secret of seed.secrets)
    expect(foreign.text, `${route.key} leaks owner content`).not.toContain(secret);
  const owner = await sendAs(world, probe, OWNER_LEARNER);
  const detail = `${route.key} as its owner: ${owner.text.slice(0, 300)}`;
  if (fixture.ownerKnownGap === undefined) {
    expect(owner.status, detail).toBeGreaterThanOrEqual(200);
    expect(owner.status, detail).toBeLessThan(300);
  } else {
    expect(owner.status, `${detail} (known gap: ${fixture.ownerKnownGap})`).toBe(500);
  }
}

/** A browser session for a learner that `tokenFor` already seeded. Token management is session-only, so it needs a cookie. */
async function sessionCookieFor(
  world: Pick<World, "app" | "auth">,
  learner: string,
): Promise<string> {
  await tokenFor(world.app, learner);
  const login = await world.auth.login({
    email: `${learner}@example.test`,
    password: TEST_PASSWORD,
    ip: undefined,
    userAgent: undefined,
  });
  if (login.kind !== "ok") throw new Error(`login for ${learner} returned ${login.kind}`);
  return `${SESSION_COOKIE}=${login.sessionToken}`;
}

const parameterized = mountedRoutes(discovery.app).filter((route) => route.params.length > 0);

describe("IDOR: owner-scoped routes from the mounted route table", () => {
  it("reads the parameterized routes from the mounted table, including the SSE stream", () => {
    expect(parameterized.map((route) => route.key)).toEqual(
      expect.arrayContaining([
        "GET /threads/{threadId}",
        "POST /sessions/{sessionId}/turns",
        "GET /sessions/{sessionId}/stream",
      ]),
    );
  });

  it("allow-lists only mounted parameterized routes, each with a reason", () => {
    const mounted = parameterized.map((route) => route.operationId);
    const allowlisted = { ...PUBLIC_ROUTE_ALLOWLIST, ...OWNERLESS_ROUTE_ALLOWLIST };
    for (const [operationId, reason] of Object.entries(allowlisted)) {
      expect(reason ?? "", `${operationId} needs a reason`).not.toBe("");
      expect(
        mounted,
        `${operationId} is allow-listed but not mounted with a path parameter`,
      ).toContain(operationId);
    }
  });

  it("names the operationId of a parameterized route that has no fixture", () => {
    const route: MountedRoute = {
      method: "GET",
      honoPath: "/v1/widgets/:widgetId",
      key: "GET /widgets/{widgetId}",
      operationId: "getWidgetsByWidgetId",
      params: ["widgetId"],
    };
    expect(() => fixtureFor(route)).toThrow(
      "no IDOR fixture for getWidgetsByWidgetId (GET /widgets/{widgetId})",
    );
  });

  it.each(parameterized)(
    "$key hides another learner's resource and serves the owner",
    async (route) => {
      await assertRoute(route);
    },
  );
});

describe("IDOR: references outside the route table", () => {
  it("does not anchor a turn on another learner's moment or on a moment of another thread", async () => {
    const world = freshWorld();
    const owner = await seedOwnedThread(world.app, OWNER_LEARNER);
    const momentId = await seedMoment(world.persistence, owner);
    const foreign = await seedOwnedThread(world.app, FOREIGN_LEARNER);
    const otherThread = await seedOwnedThread(world.app, OWNER_LEARNER);
    const anchored = (sessionId: string, learner: string) =>
      postTurn(world.app, sessionId, utteranceBody(1, { fromMomentId: momentId }), learner);
    expect((await anchored(foreign.sessionId, FOREIGN_LEARNER)).status).toBe(404);
    expect((await anchored(otherThread.sessionId, OWNER_LEARNER)).status).toBe(404);
    expect((await anchored(owner.sessionId, OWNER_LEARNER)).status).toBe(202);
  });

  it("does not schedule the erasure of another learner's thread", async () => {
    const world = freshWorld();
    const owned = await seedOwnedThread(world.app, OWNER_LEARNER);
    const cookie = await sessionCookieFor(world, FOREIGN_LEARNER);
    const erase = {
      method: "POST",
      path: "/v1/me/erase",
      body: { scope: "thread", threadId: owned.threadId },
      anonymous: true,
      headers: { cookie, origin: TEST_WEB_ORIGIN },
    };
    expect((await sendJson(world.app, erase)).status).toBe(404);
    const still = await sendJson(world.app, {
      method: "GET",
      path: `/v1/threads/${owned.threadId}`,
      as: OWNER_LEARNER,
    });
    expect(still.status).toBe(200);
  });
});

describe("IDOR: personal access tokens", () => {
  it("does not revoke another learner's personal access token", async () => {
    const world = freshWorld();
    await tokenFor(world.app, OWNER_LEARNER);
    await tokenFor(world.app, FOREIGN_LEARNER);
    const ownerCookie = await sessionCookieFor(world, OWNER_LEARNER);
    const foreignCookie = await sessionCookieFor(world, FOREIGN_LEARNER);
    const headers = { origin: TEST_WEB_ORIGIN };
    const created = await sendJson(world.app, {
      method: "POST",
      path: "/v1/auth/tokens",
      body: { name: "ci", scopes: ["read"] },
      anonymous: true,
      headers: { ...headers, cookie: ownerCookie },
    });
    expect(created.status).toBe(201);
    const tokenId = String((bodyOf(created).record as { id: unknown }).id);
    const revoked = await sendJson(world.app, {
      method: "DELETE",
      path: `/v1/auth/tokens?id=${tokenId}`,
      anonymous: true,
      headers: { ...headers, cookie: foreignCookie },
    });
    expect(revoked.status).toBe(404);
    const listed = await sendJson(world.app, {
      method: "GET",
      path: "/v1/auth/tokens",
      anonymous: true,
      headers: { cookie: ownerCookie },
    });
    expect(listed.body).toEqual(expect.arrayContaining([expect.objectContaining({ id: tokenId })]));
  });
});
