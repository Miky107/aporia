import { expect, test } from "@playwright/test";
import type { Page, Route } from "@playwright/test";

const THREAD_ID = "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed";
const SESSION_ID = "f47ac10b-58cc-4372-a567-0e02b2c3d479";
const MOMENT_ID = "9f1f6a4e-2c3d-4e5f-8a9b-0c1d2e3f4a5b";
const NOW = "2026-10-19T10:00:00Z";
const STREAM_PATH = `/api/v1/sessions/${SESSION_ID}/events`;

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
      }),
    }),
  );
  await page.route("**/api/v1/threads/*/sessions", (route: Route) =>
    route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ sessionId: SESSION_ID, streamUrl: STREAM_PATH }),
    }),
  );
  await page.route("**/api/v1/sessions/*/turns", (route: Route) => route.fulfill({ status: 202 }));
  await page.route(/\/api\/v1\/sessions\/[^/]+\/events/, (route: Route) =>
    route.fulfill({
      status: 200,
      contentType: "text/event-stream",
      body: streamBody(),
    }),
  );
}

test("first turn moves from landing to chat with the Fig. 1 card", async ({ page }) => {
  await stubApi(page);
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1, name: "Aporia" })).toBeVisible();

  await page.getByRole("textbox", { name: "Message for the tutor" }).fill("integrals");
  await page.keyboard.press("Enter");

  const chat = page.getByRole("log", { name: "Conversation" });
  await expect(chat).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Panel de momentos" })).toBeVisible();
  await expect(chat).toContainText("Let's start with integrals.");
  await expect(
    chat.getByRole("button", { name: "View Fig. 1: Words as numbers", exact: true }),
  ).toBeVisible();
});
