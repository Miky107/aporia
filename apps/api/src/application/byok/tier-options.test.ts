import { describe, expect, it } from "vitest";
import { byokSource } from "../../test-support/byok-kit.js";
import { byokProvider, type ByokProvider } from "./providers.js";
import {
  effectiveModels,
  mergePicks,
  pickViolations,
  tierChoices,
  tierOptions,
} from "./tier-options.js";

const source = byokSource();

function provider(id: string): ByokProvider {
  const found = byokProvider(id);
  if (found === undefined) throw new Error(`unknown provider ${id}`);
  return found;
}

describe("tierOptions", () => {
  it("offers the provider's models.yaml models for each tier", () => {
    expect(tierOptions(source, provider("openai"), "economy")).toEqual(["gpt-5-mini"]);
    expect(tierOptions(source, provider("openai"), "intermediate")).toEqual(["gpt-5"]);
    expect(tierOptions(source, provider("openai"), "advanced")).toEqual(["gpt-5"]);
    expect(tierOptions(source, provider("anthropic"), "economy")).toEqual(["claude-haiku-5-5"]);
  });

  it("offers nothing for free-text and speech providers", () => {
    expect(tierOptions(source, provider("openrouter"), "economy")).toEqual([]);
    expect(tierOptions(source, provider("deepgram"), "economy")).toEqual([]);
  });
});

describe("tierChoices", () => {
  it("falls back to the profile's preferred model when nothing is picked", () => {
    const choices = tierChoices(source, provider("google"), {});
    expect(choices.economy).toEqual({
      selected: null,
      default: "gemini-2-5-flash",
      options: ["gemini-2-5-flash"],
      freeText: false,
    });
    expect(choices.advanced.default).toBe("gemini-2-5-pro");
  });

  it("lets an unpicked free-text tier borrow the nearest pick, cheaper first", () => {
    const choices = tierChoices(source, provider("openrouter"), {
      economy: "meta/llama-4",
      advanced: "openai/gpt-5",
    });
    expect(choices.economy).toMatchObject({ selected: "meta/llama-4", freeText: true });
    expect(choices.intermediate).toMatchObject({ selected: null, default: "meta/llama-4" });
  });

  it("ignores a stored pick the catalog no longer offers", () => {
    expect(
      tierChoices(source, provider("openai"), { economy: "gpt-3" }).economy.selected,
    ).toBeNull();
  });
});

describe("effectiveModels", () => {
  it("is the pick, else the default, per tier", () => {
    expect(effectiveModels(source, provider("openai"), { advanced: "gpt-5" })).toEqual({
      economy: "gpt-5-mini",
      intermediate: "gpt-5",
      advanced: "gpt-5",
    });
  });

  it("is empty for speech providers and for free-text ones with no pick", () => {
    expect(effectiveModels(source, provider("elevenlabs"), {})).toEqual({});
    expect(effectiveModels(source, provider("ollama"), {})).toEqual({});
  });
});

describe("pickViolations", () => {
  it("accepts offered models and clears", () => {
    expect(
      pickViolations(source, provider("openai"), { economy: "gpt-5-mini", advanced: null }),
    ).toEqual([]);
  });

  it("refuses a model outside the tier, a malformed free-text id and speech providers", () => {
    expect(pickViolations(source, provider("openai"), { economy: "gpt-5" })).toEqual([
      "economy: gpt-5 is not offered for this tier",
    ]);
    expect(pickViolations(source, provider("openrouter"), { economy: "has space" })).toEqual([
      "economy: not a model id",
    ]);
    expect(pickViolations(source, provider("deepgram"), {})).toEqual([
      "deepgram has no text models",
    ]);
  });
});

describe("mergePicks", () => {
  it("sets with a string, clears with null and keeps an absent tier", () => {
    expect(
      mergePicks({ economy: "a", intermediate: "b" }, { economy: "c", intermediate: null }),
    ).toEqual({ economy: "c" });
    expect(mergePicks({ advanced: "x" }, {})).toEqual({ advanced: "x" });
  });
});
