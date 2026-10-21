import { PROVIDER_REGISTRY } from "@aporia/core/generated";
import { describe, expect, it } from "vitest";

import { en } from "../../i18n/en";
import { es } from "../../i18n/es";
import {
  acceptsKey,
  endpointField,
  endpointPreset,
  oauthProvider,
  offersOAuth,
  PROVIDERS,
  providerLabel,
  providersFor,
  tosNoteKey,
} from "./providers";

const serverIds = PROVIDER_REGISTRY.filter((spec) => spec.runtime.includes("server")).map(
  (spec) => spec.id,
);

describe("provider list from the registry", () => {
  it("offers every server-runtime registry provider once, and only registry ids", () => {
    expect([...PROVIDERS].sort()).toEqual([...serverIds].sort());
    expect(new Set(PROVIDERS).size).toBe(PROVIDERS.length);
    expect(PROVIDERS).not.toContain("custom");
  });

  it("leaves desktop-only local runtimes to the desktop", () => {
    expect(PROVIDERS).not.toContain("ollama-local");
    expect(PROVIDERS).not.toContain("lmstudio");
    expect(providersFor("desktop").map((spec) => spec.id)).toContain("lmstudio");
  });

  it("lists text providers in routing order, then voice providers", () => {
    const text = serverIds.filter((id) => !["deepgram", "elevenlabs"].includes(id));
    expect(PROVIDERS).toEqual([...text, "deepgram", "elevenlabs"]);
  });

  it("names providers with the registry label", () => {
    for (const spec of PROVIDER_REGISTRY) {
      expect(providerLabel(spec.id)).toBe(spec.label.en);
    }
  });
});

describe("provider fields from the registry", () => {
  it("asks for an endpoint only where the learner may choose it", () => {
    expect(endpointField("anthropic")).toBe("none");
    expect(endpointField("mistral")).toBe("none");
    expect(endpointField("ollama")).toBe("optional");
    expect(endpointField("openai-compatible")).toBe("required");
    expect(endpointPreset("ollama")).toBe("https://ollama.com/v1");
    expect(endpointPreset("mistral")).toBeUndefined();
  });

  it("takes a key unless the only method is none, and offers OAuth where the registry does", () => {
    expect(acceptsKey("openai")).toBe(true);
    expect(acceptsKey("lmstudio")).toBe(false);
    expect(offersOAuth("openrouter")).toBe(true);
    expect(acceptsKey("openrouter")).toBe(true);
    expect(offersOAuth("anthropic")).toBe(false);
    expect(oauthProvider("openrouter")).toBe("openrouter");
    expect(oauthProvider("anthropic")).toBeUndefined();
    expect(oauthProvider("openai-chatgpt")).toBeUndefined();
  });

  it("has a catalog note in both languages for every registry terms note", () => {
    expect(tosNoteKey("anthropic")).toBe("models.tos.no_consumer_login");
    expect(tosNoteKey("openai")).toBeUndefined();
    for (const spec of PROVIDER_REGISTRY.filter((entry) => entry.tosNote !== undefined)) {
      const key = tosNoteKey(spec.id);
      expect(key, spec.id).toBeDefined();
      if (key !== undefined) expect(es[key]).not.toBe(en[key]);
    }
  });
});
