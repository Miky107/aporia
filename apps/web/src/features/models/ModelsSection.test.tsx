import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NOW } from "../../test/fixtures";
import type * as ModelsApi from "./api";
import { ApiError } from "./api";
import { ModelsSection } from "./ModelsSection";
import { rememberOAuthStart } from "./oauthReturn";

const api = vi.hoisted(() => ({
  listConnections: vi.fn(),
  storeCredential: vi.fn(),
  deleteConnection: vi.fn(),
  setModels: vi.fn(),
  testConnection: vi.fn(),
  startProviderOAuth: vi.fn(),
  completeProviderOAuth: vi.fn(),
}));

vi.mock("./api", async (importOriginal) => ({
  ...(await importOriginal<typeof ModelsApi>()),
  ...api,
}));

const KEY = "sk-web-secret-0042";

/** Opens a provider from the picker's grouped list. */
async function pick(name: string | RegExp): Promise<void> {
  await userEvent.click(await screen.findByRole("button", { name }));
}

const choice = (fallback: string | null, options: string[], freeText = false) => ({
  selected: null,
  default: fallback,
  options,
  freeText,
});

const OPENAI: ModelsApi.ProviderConnection = {
  provider: "openai",
  auth: { method: "api_key" },
  baseUrl: null,
  last4: "0042",
  createdAt: NOW,
  status: "untested",
  validatedAt: null,
  routable: true,
  tiers: {
    economy: choice("gpt-5-mini", ["gpt-5-mini", "gpt-5-nano"]),
    intermediate: choice("gpt-5-mini", ["gpt-5-mini"]),
    advanced: choice("gpt-5", ["gpt-5"]),
  },
};

const OPENROUTER: ModelsApi.ProviderConnection = {
  ...OPENAI,
  provider: "openrouter",
  auth: { method: "oauth_pkce" },
  last4: "9876",
  tiers: {
    economy: choice(null, [], true),
    intermediate: choice(null, [], true),
    advanced: choice(null, [], true),
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  api.listConnections.mockResolvedValue([OPENAI]);
});

afterEach(() => {
  window.history.replaceState(null, "", "/");
});

describe("ModelsSection connections", () => {
  it("lists a connection by its last four characters, status and tier defaults", async () => {
    render(<ModelsSection />);
    expect(await screen.findByText("Key ending in 0042")).toBeInTheDocument();
    expect(screen.getByText("Not tested yet")).toHaveAttribute("data-status", "untested");
    expect(screen.getByRole("combobox", { name: "Economy" })).toHaveDisplayValue(
      "Default (gpt-5-mini)",
    );
    expect(document.body.textContent).not.toContain(KEY);
  });

  it("saves a pasted key write-only and reloads the list", async () => {
    api.listConnections.mockResolvedValueOnce([]);
    api.storeCredential.mockResolvedValue(undefined);
    render(<ModelsSection />);
    expect(await screen.findByText(/No keys yet/)).toBeInTheDocument();
    await pick("OpenAI");
    const field = screen.getByLabelText("API key");
    expect(field).toHaveAttribute("type", "password");
    await userEvent.type(field, KEY);
    await userEvent.click(screen.getByRole("button", { name: "Save key" }));
    expect(api.storeCredential).toHaveBeenCalledWith({ provider: "openai", apiKey: KEY });
    expect(await screen.findByText(/Key saved/)).toBeInTheDocument();
    expect(field).toHaveValue("");
    expect(api.listConnections).toHaveBeenCalledTimes(2);
  });

  it("asks an OpenAI-compatible endpoint for its URL and says when it is refused", async () => {
    api.storeCredential.mockRejectedValue(new ApiError(422, "/settings/providers"));
    render(<ModelsSection />);
    await pick(/OpenAI-compatible/);
    await userEvent.type(screen.getByLabelText("API key"), KEY);
    await userEvent.type(screen.getByLabelText("Endpoint URL (https)"), "https://10.0.0.1/v1");
    await userEvent.click(screen.getByRole("button", { name: "Save key" }));
    expect(api.storeCredential).toHaveBeenCalledWith({
      provider: "openai-compatible",
      apiKey: KEY,
      baseUrl: "https://10.0.0.1/v1",
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(/public https address/);
  });

  it("offers a retry when the list cannot load, and sign-in when signed out", async () => {
    api.listConnections.mockRejectedValueOnce(new Error("down"));
    const { unmount } = render(<ModelsSection />);
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Key ending in 0042")).toBeInTheDocument();
    unmount();
    api.listConnections.mockRejectedValueOnce(new ApiError(401, "/settings/providers"));
    render(<ModelsSection />);
    expect(await screen.findByText(/You are signed out/)).toBeInTheDocument();
  });
});

describe("ModelsSection test and delete", () => {
  it("shows a passing test on the connection", async () => {
    api.testConnection.mockResolvedValue({
      provider: "openai",
      status: "ok",
      model: "gpt-5",
      validatedAt: NOW,
    });
    render(<ModelsSection />);
    await userEvent.click(await screen.findByRole("button", { name: "Test connection" }));
    expect(await screen.findByText("Working · tested with gpt-5")).toHaveAttribute(
      "role",
      "status",
    );
    expect(screen.getByText("Working", { selector: ".models-status" })).toHaveAttribute(
      "data-status",
      "ok",
    );
  });

  it("says when to try again after too many tests", async () => {
    api.testConnection.mockRejectedValue(
      new ApiError(429, "/x", { code: "rate-limited", retryAfterSeconds: 17 }),
    );
    render(<ModelsSection />);
    await userEvent.click(await screen.findByRole("button", { name: "Test connection" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Try again in 17 s.");
  });

  it("deletes after confirming and keeps the card when deleting fails", async () => {
    api.deleteConnection.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(undefined);
    render(<ModelsSection />);
    await userEvent.click(await screen.findByRole("button", { name: "Delete key" }));
    const dialog = screen.getByRole("alertdialog", { name: "Delete the OpenAI key?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The key was not deleted.");
    await userEvent.click(screen.getByRole("button", { name: "Delete key" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(api.deleteConnection).toHaveBeenLastCalledWith("openai");
    expect(screen.queryByText("Key ending in 0042")).not.toBeInTheDocument();
  });
});

describe("ModelsSection tiers", () => {
  it("saves a catalog pick and sends the untouched tiers as defaults", async () => {
    api.setModels.mockImplementation((_provider: string, models: ModelsApi.ProviderModels) =>
      Promise.resolve({
        ...OPENAI,
        tiers: { ...OPENAI.tiers, economy: { ...OPENAI.tiers.economy, selected: models.economy } },
      }),
    );
    render(<ModelsSection />);
    await userEvent.selectOptions(
      await screen.findByRole("combobox", { name: "Economy" }),
      "gpt-5-nano",
    );
    await userEvent.click(screen.getByRole("button", { name: "Save models" }));
    expect(api.setModels).toHaveBeenCalledWith("openai", {
      economy: "gpt-5-nano",
      intermediate: null,
      advanced: null,
    });
    expect(await screen.findByText("Models saved.")).toBeInTheDocument();
  });

  it("asks a free-text endpoint to name a model per tier", async () => {
    api.listConnections.mockResolvedValue([OPENROUTER]);
    api.setModels.mockResolvedValue(OPENROUTER);
    render(<ModelsSection />);
    expect(await screen.findByText(/Name at least one model/)).toBeInTheDocument();
    expect(screen.getByText("Connected with OpenRouter · key ending in 9876")).toBeInTheDocument();
    await userEvent.type(screen.getByRole("textbox", { name: "Economy" }), "openai/gpt-5-mini");
    expect(screen.queryByText(/Name at least one model/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save models" }));
    expect(api.setModels).toHaveBeenCalledWith("openrouter", {
      economy: "openai/gpt-5-mini",
      intermediate: null,
      advanced: null,
    });
  });
});

describe("ModelsSection OAuth sign-in", () => {
  it("keeps the state in this tab and leaves for the provider, with a spending-limit hint", async () => {
    const authorizeUrl = "https://openrouter.ai/auth?code_challenge=x&state=s1";
    api.startProviderOAuth.mockResolvedValue({ authorizeUrl, state: "s1", expiresAt: NOW });
    const navigate = vi.fn();
    render(<ModelsSection navigate={navigate} />);
    await pick("OpenRouter");
    expect(screen.getByText(/set a credit limit/)).toBeInTheDocument();
    expect(screen.getByText("Or paste an API key")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Connect with OpenRouter" }));
    expect(api.startProviderOAuth).toHaveBeenCalledWith("openrouter");
    expect(navigate).toHaveBeenCalledWith(authorizeUrl);
    expect(JSON.parse(window.sessionStorage.getItem("aporia.oauth.pending") ?? "null")).toEqual({
      provider: "openrouter",
      state: "s1",
    });
  });

  it("finishes the connection on return and clears the code from the address", async () => {
    rememberOAuthStart("openrouter", "s1", window.sessionStorage);
    window.history.replaceState(null, "", "/settings?code=c1");
    api.completeProviderOAuth.mockResolvedValue(OPENROUTER);
    render(<ModelsSection />);
    expect(await screen.findByText(/OpenRouter is connected/)).toBeInTheDocument();
    expect(api.completeProviderOAuth).toHaveBeenCalledWith("openrouter", {
      code: "c1",
      state: "s1",
    });
    expect(window.location.search).toBe("");
    expect(api.listConnections).toHaveBeenCalledTimes(2);
  });

  it("refuses a code this tab did not ask for and reports a stale or failed exchange", async () => {
    window.history.replaceState(null, "", "/settings?code=c1");
    const { unmount } = render(<ModelsSection />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/expired or was not started here/);
    expect(api.completeProviderOAuth).not.toHaveBeenCalled();
    unmount();
    rememberOAuthStart("openrouter", "s2", window.sessionStorage);
    window.history.replaceState(null, "", "/settings?code=c2");
    api.completeProviderOAuth.mockRejectedValue(new ApiError(502, "/x"));
    render(<ModelsSection />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The provider could not be connected.",
    );
  });
});

describe("ModelsSection form follows the registry", () => {
  it("shows a fixed endpoint read-only and the terms note where the registry has one", async () => {
    api.storeCredential.mockResolvedValue(undefined);
    render(<ModelsSection />);
    expect(await screen.findByRole("button", { name: "Mistral" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /this computer/ })).toBeNull();
    await pick("Anthropic");
    expect(screen.getByText(/terms do not allow signing in here/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Choose another provider" }));
    await pick("Mistral");
    expect(screen.queryByText(/terms do not allow signing in here/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Endpoint URL (https)")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Endpoint")).toHaveAttribute("readonly");
    await userEvent.type(screen.getByLabelText("API key"), KEY);
    await userEvent.click(screen.getByRole("button", { name: "Save key" }));
    expect(api.storeCredential).toHaveBeenCalledWith({ provider: "mistral", apiKey: KEY });
  });

  it("offers the preset endpoint of a preset-editable provider and sends none when left empty", async () => {
    api.storeCredential.mockResolvedValue(undefined);
    render(<ModelsSection />);
    await pick("Ollama");
    const endpoint = screen.getByLabelText("Endpoint URL (https)");
    expect(endpoint).not.toBeRequired();
    expect(endpoint).toHaveAttribute("placeholder", "https://ollama.com/v1");
    expect(screen.getByText("Leave empty to use https://ollama.com/v1.")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("API key"), KEY);
    await userEvent.click(screen.getByRole("button", { name: "Save key" }));
    expect(api.storeCredential).toHaveBeenCalledWith({ provider: "ollama", apiKey: KEY });
  });

  it("says a keyless local connection needs no key", async () => {
    api.listConnections.mockResolvedValue([
      { ...OPENROUTER, provider: "lmstudio", auth: { method: "none" }, last4: "" },
    ]);
    render(<ModelsSection />);
    expect(await screen.findByText("No key needed")).toBeInTheDocument();
    expect(screen.getByText("LM Studio (this computer)")).toBeInTheDocument();
  });
});
