import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const NOW = "2026-10-20T10:00:00Z";
const problem = { type: "https://aporia.dev/problems/not-found", title: "Not found", status: 404 };

/** A signed-in learner with nothing due, an empty library and no earlier privacy requests; any other call answers 404. */
async function stubSignedIn(page: Page): Promise<void> {
  await page.route("**/api/v1/**", (route) =>
    route.fulfill({
      status: 404,
      contentType: "application/problem+json",
      body: JSON.stringify(problem),
    }),
  );
  await page.route("**/api/v1/auth/me", (route) =>
    route.fulfill({
      json: {
        id: "0b1d2c3e-4f50-4a61-8b72-9c83d94ea5f6",
        email: "ana@example.test",
        emailVerified: true,
        createdAt: NOW,
      },
    }),
  );
  await page.route("**/api/v1/review/summary", (route) =>
    route.fulfill({ json: { dueCount: 0, nextDueAt: null } }),
  );
  await page.route("**/api/v1/review/next", (route) => route.fulfill({ status: 204 }));
  await page.route(/\/api\/v1\/notebook\/review/, (route) =>
    route.fulfill({ json: { items: [], nextCursor: null } }),
  );
  await page.route(/\/api\/v1\/materials(\?.*)?$/, (route) =>
    route.fulfill({ json: { items: [] } }),
  );
  await page.route("**/api/v1/me/consents", (route) =>
    route.fulfill({ json: { items: [], policyVersion: 1 } }),
  );
  await page.route(/\/api\/v1\/me\/(exports|erase)(\?.*)?$/, (route) =>
    route.fulfill({ json: { items: [], nextCursor: null } }),
  );
}

test.use({ locale: "en-US" });

test("review with nothing due says so calmly", async ({ page }) => {
  await stubSignedIn(page);
  await page.goto("/review");
  await expect(page.getByRole("heading", { level: 1, name: "Review" })).toBeVisible();
  await expect(page.getByText("Nothing to bring back right now.")).toBeVisible();
});

test("the library invites a first upload", async ({ page }) => {
  await stubSignedIn(page);
  await page.goto("/library");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Choose a file" })).toBeVisible();
});

test("settings offers a copy of the data", async ({ page }) => {
  await stubSignedIn(page);
  await page.goto("/settings");
  await expect(page.getByRole("button", { name: "Prepare my copy" })).toBeVisible();
  await expect(page.getByRole("switch").first()).toBeVisible();
  await expect(page.getByText("Earlier requests could not be loaded.")).toHaveCount(0);
});
