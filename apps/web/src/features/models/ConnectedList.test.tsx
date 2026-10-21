import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { NOW } from "../../test/fixtures";
import type * as ModelsApi from "./api";
import { ApiError } from "./api";
import { ConnectedList } from "./ConnectedList";
import type { ModelsControls } from "./useModels";
import { applyOrder, moveProvider } from "./useFallbackOrder";

const api = vi.hoisted(() => ({ saveProviderOrder: vi.fn() }));

vi.mock("./api", async (importOriginal) => ({
  ...(await importOriginal<typeof ModelsApi>()),
  ...api,
}));

const choice = { selected: null, default: "m", options: ["m"], freeText: false };

const connection = (provider: ModelsApi.ProviderId): ModelsApi.ProviderConnection => ({
  provider,
  auth: { method: "api_key" },
  baseUrl: null,
  last4: "0042",
  createdAt: NOW,
  status: "untested",
  validatedAt: null,
  routable: true,
  tiers: { economy: choice, intermediate: choice, advanced: choice },
});

function renderList(providers: ModelsApi.ProviderId[]): void {
  const controls: ModelsControls = {
    view: { kind: "ready", items: providers.map(connection) },
    oauth: { kind: "idle" },
    retry: vi.fn(),
    add: vi.fn(),
    remove: vi.fn(),
    test: vi.fn(),
    saveModels: vi.fn(),
    connectOAuth: vi.fn(),
  };
  render(<ConnectedList controls={controls} />);
}

const titles = (): string[] =>
  screen
    .getAllByRole("listitem")
    .map((item) => within(item).getAllByText(/Anthropic|OpenAI|Groq/u)[0]?.textContent ?? "");

describe("fallback order helpers", () => {
  it("moves within bounds and returns the same array at an edge", () => {
    const ids: ModelsApi.ProviderId[] = ["groq", "openai", "xai"];
    expect(moveProvider(ids, "xai", -1)).toEqual(["groq", "xai", "openai"]);
    expect(moveProvider(ids, "groq", -1)).toBe(ids);
  });

  it("keeps the server order when nothing was moved", () => {
    const items = (["groq", "openai"] as const).map(connection);
    expect(applyOrder(items, null)).toBe(items);
    expect(applyOrder(items, ["openai"]).map((i) => i.provider)).toEqual(["openai", "groq"]);
  });
});

describe("connected list reorder", () => {
  it("moves a provider with the keyboard, saves the order and keeps focus", async () => {
    api.saveProviderOrder.mockResolvedValue(undefined);
    renderList(["anthropic", "openai", "groq"]);
    expect(screen.getByRole("button", { name: "Move Anthropic up" })).toBeDisabled();
    const down = screen.getByRole("button", { name: "Move Anthropic down" });
    down.focus();
    await userEvent.keyboard("{Enter}");
    expect(api.saveProviderOrder).toHaveBeenCalledWith(["openai", "anthropic", "groq"]);
    expect(titles()).toEqual(["OpenAI", "Anthropic", "Groq"]);
    expect(await screen.findByText("Anthropic is now priority 2.")).toBeInTheDocument();
    expect(document.activeElement?.id).toBe("models-order-anthropic-down");
  });

  it("goes back and retires the controls when the API has no order route", async () => {
    api.saveProviderOrder.mockRejectedValue(new ApiError(404, "/settings/providers/order"));
    renderList(["anthropic", "openai"]);
    await userEvent.click(screen.getByRole("button", { name: "Move OpenAI up" }));
    expect(await screen.findByText(/default order/u)).toBeVisible();
    expect(titles()).toEqual(["Anthropic", "OpenAI"]);
    expect(screen.queryByRole("button", { name: /Move .* up/u })).toBeNull();
  });

  it("goes back and says so when saving fails", async () => {
    api.saveProviderOrder.mockRejectedValue(new ApiError(500, "/settings/providers/order"));
    renderList(["anthropic", "openai"]);
    await userEvent.click(screen.getByRole("button", { name: "Move OpenAI up" }));
    expect(await screen.findByRole("alert")).toBeVisible();
    expect(titles()).toEqual(["Anthropic", "OpenAI"]);
  });

  it("shows no reorder controls with a single connection", () => {
    renderList(["openai"]);
    expect(screen.queryByRole("button", { name: /Move/u })).toBeNull();
  });
});
