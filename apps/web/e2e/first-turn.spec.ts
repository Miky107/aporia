import { expect, test } from "@playwright/test";
import type { Page, Route } from "@playwright/test";

const THREAD_ID = "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed";
const SESSION_ID = "f47ac10b-58cc-4372-a567-0e02b2c3d479";
const MOMENT_ID = "9f1f6a4e-2c3d-4e5f-8a9b-0c1d2e3f4a5b";
const NOW = "2026-10-19T10:00:00Z";
// The API answers with its own absolute stream URL; the client maps it onto the same-origin /api proxy.
const STREAM_URL = `http://localhost:8787/v1/sessions/${SESSION_ID}/stream`;

const SCENE_SPEC = {
  version: "1",
  model: { kind: "function", checks: [{ kind: "equals" }] },
  primitives: [{ type: "axis", id: "x-axis" }],
};

function frame(id: number, name: string, payload: Record<string, unknown>): string {
  const data = { schemaVersion: "1", seq: id, turnId: "turn-1", ts: NOW, ...payload };
  return `id: ${String(id)}\nevent: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
}

/** Stream body: a tutor delta, then the moment the tutor opens. */
function streamBody(): string {
  return [
    frame(1, "tutor.delta", { text: "Let's start with integrals." }),
    frame(2, "moment.created", {
      id: MOMENT_ID,
      threadId: THREAD_ID,
      sessionId: SESSION_ID,
      turnId: "turn-1",
      title: "Words as numbers",
      figNumber: 1,
      spec: SCENE_SPEC,
      userParams: {},
      createdAt: NOW,
    }),
  ].join("");
}

async function stubApi(page: Page): Promise<void> {
  await page.route("**/api/v1/auth/me", (route: Route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: "7d1f4c2e-9a3b-4f5e-8c6d-1a2b3c4d5e6f",
        email: "ana@example.test",
        emailVerified: true,
        createdAt: NOW,
        displayName: "Ana",
      }),
    }),
  );
  await page.route("**/api/v1/threads", (route: Route) =>
    route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({
        id: THREAD_ID,
        title: "integrals",
        mode: "learn",
        state: "active",
        createdAt: NOW,
        updatedAt: NOW,
      }),
    }),
  );
  await page.route("**/api/v1/threads/*/sessions", (route: Route) =>
    route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ sessionId: SESSION_ID, streamUrl: STREAM_URL }),
    }),
  );
  await page.route("**/api/v1/sessions/*/turns", (route: Route) => route.fulfill({ status: 202 }));
  await page.route(/\/api\/v1\/sessions\/[^/]+\/stream/, (route: Route) =>
    route.fulfill({
      status: 200,
      contentType: "text/event-stream",
      body: streamBody(),
    }),
  );
}

// The interface follows the browser's language; pin it so the accessible names below are the English ones.
test.use({ locale: "en-US" });

test("first turn moves from landing to the first figure card", async ({ page }) => {
  await stubApi(page);
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1, name: "Aporia" })).toBeVisible();

  await page.getByRole("textbox", { name: "Message for the tutor" }).fill("integrals");
  await page.keyboard.press("Enter");

  await expect(page.getByRole("complementary", { name: "Comprehension map" })).toBeVisible();
  await expect(page.getByText("Let's start with integrals.")).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "Words as numbers", exact: true }),
  ).toBeVisible();
});
