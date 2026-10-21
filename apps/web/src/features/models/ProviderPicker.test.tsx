import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { setApiRuntime } from "../session/api/apiRuntime";
import { AgentsSection } from "./AgentsSection";
import type { AgentsResult } from "./agentsApi";
import { AddProvider } from "./ProviderPicker";

const DESKTOP = { apiBaseUrl: "http://127.0.0.1:47011", token: "tok" };

function renderPicker(onAdd = vi.fn(() => Promise.resolve("saved" as const))) {
  const onConnectOAuth = vi.fn();
  render(<AddProvider oauth={{ kind: "idle" }} onConnectOAuth={onConnectOAuth} onAdd={onAdd} />);
  return { onAdd, onConnectOAuth };
}

const group = (name: string): HTMLElement => screen.getByRole("group", { name });

afterEach(() => {
  setApiRuntime(null);
});

describe("provider picker", () => {
  it("groups the registry's providers under plain headings, in registry order", () => {
    renderPicker();
    const keyed = within(group("With an API key"))
      .getAllByRole("button")
      .map((b) => b.textContent);
    expect(keyed.slice(0, 3)).toEqual(["Anthropic", "OpenAI", "Google"]);
    expect(
      within(group("Gateways and compatible endpoints")).getByRole("button", {
        name: "OpenRouter",
      }),
    ).toBeVisible();
    expect(within(group("Voice")).getByRole("button", { name: "Deepgram (voice)" })).toBeVisible();
    expect(screen.queryByRole("group", { name: "On this computer" })).toBeNull();
  });

  it("searches labels, ids and accents, and says when nothing matches", async () => {
    renderPicker();
    const search = screen.getByRole("searchbox", { name: "Search providers" });
    await userEvent.type(search, "router");
    expect(screen.getAllByRole("group")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "OpenRouter" })).toBeVisible();
    await userEvent.clear(search);
    await userEvent.type(search, "xai");
    expect(screen.getByRole("button", { name: "xAI" })).toBeVisible();
    await userEvent.clear(search);
    await userEvent.type(search, "nothing-like-this");
    expect(screen.getByRole("status")).toHaveTextContent(
      "No provider matches “nothing-like-this”.",
    );
  });
});

describe("forms by auth method", () => {
  it("api_key: the registry key format as placeholder and its docs link", async () => {
    const { onAdd } = renderPicker();
    await userEvent.click(screen.getByRole("button", { name: "Anthropic" }));
    expect(screen.getByRole("heading", { name: "Connect Anthropic" })).toBeVisible();
    expect(screen.getByLabelText("API key")).toHaveAttribute("placeholder", "sk-ant-…");
    expect(screen.getByRole("link", { name: "Where to get a Anthropic key" })).toHaveAttribute(
      "href",
      "https://console.anthropic.com/settings/keys",
    );
    await userEvent.type(screen.getByLabelText("API key"), "sk-ant-1");
    await userEvent.click(screen.getByRole("button", { name: "Save key" }));
    expect(onAdd).toHaveBeenCalledWith({ provider: "anthropic", apiKey: "sk-ant-1" });
  });

  it("oauth: one generic block that starts the provider's sign-in, next to the key form", async () => {
    const { onConnectOAuth } = renderPicker();
    await userEvent.click(screen.getByRole("button", { name: "OpenRouter" }));
    await userEvent.click(screen.getByRole("button", { name: "Connect with OpenRouter" }));
    expect(onConnectOAuth).toHaveBeenCalledWith("openrouter");
    expect(screen.getByLabelText("API key")).toBeVisible();
  });

  it("fixed endpoint: shown read-only and never sent", async () => {
    const { onAdd } = renderPicker();
    await userEvent.click(screen.getByRole("button", { name: "Groq" }));
    const endpoint = screen.getByLabelText("Endpoint");
    expect(endpoint).toHaveAttribute("readonly");
    expect((endpoint as HTMLInputElement).value).toMatch(/^https:\/\//u);
    await userEvent.type(screen.getByLabelText("API key"), "gsk-1");
    await userEvent.click(screen.getByRole("button", { name: "Save key" }));
    expect(onAdd).toHaveBeenCalledWith({ provider: "groq", apiKey: "gsk-1" });
  });

  it("none: on the desktop, a local address with no key field", async () => {
    setApiRuntime(DESKTOP);
    const { onAdd } = renderPicker();
    await userEvent.click(
      within(group("On this computer")).getByRole("button", { name: "LM Studio (this computer)" }),
    );
    expect(screen.queryByLabelText("API key")).toBeNull();
    const address = screen.getByLabelText("Local address");
    expect(address).toHaveAttribute("placeholder", "http://localhost:1234/v1");
    expect(
      screen.getByRole("link", { name: "How to install LM Studio (this computer)" }),
    ).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Connect" }));
    expect(onAdd).toHaveBeenCalledWith({ provider: "lmstudio" });
    expect(await screen.findByText(/Connected. Test it/)).toBeVisible();
  });
});

describe("desktop-only agents", () => {
  const ready: AgentsResult = {
    kind: "ready",
    agents: [
      {
        id: "claude-code",
        name: "Claude Code",
        transport: "acp",
        available: true,
        version: "2.1.0",
        notes: null,
        selectable: false,
      },
      {
        id: "codex",
        name: "Codex",
        transport: "acp",
        available: false,
        version: null,
        notes: null,
        selectable: false,
      },
    ],
  };

  it("never renders in hosted web", () => {
    const load = vi.fn(() => Promise.resolve(ready));
    const { container } = render(<AgentsSection load={load} />);
    expect(container).toBeEmptyDOMElement();
    expect(load).not.toHaveBeenCalled();
  });

  it("lists installed and missing agents read-only on the desktop", async () => {
    setApiRuntime(DESKTOP);
    render(<AgentsSection load={() => Promise.resolve(ready)} />);
    expect(await screen.findByText("Installed · 2.1.0")).toBeVisible();
    expect(screen.getByText("Not installed")).toBeVisible();
    expect(screen.getByText(/Claude Code or Codex/)).toBeVisible();
    expect(screen.getByText(/Shown for reference/)).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("says so calmly when the API cannot list agents", async () => {
    setApiRuntime(DESKTOP);
    render(<AgentsSection load={() => Promise.resolve({ kind: "unavailable" })} />);
    expect(await screen.findByText(/cannot look for agents yet/)).toBeVisible();
  });
});
