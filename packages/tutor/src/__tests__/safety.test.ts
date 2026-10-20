import { describe, expect, it } from "vitest";
import { crisisResources, crisisText, redirectText } from "../safety/crisis-text.js";
import { createGuardrailsSafetyScreen } from "../safety/guardrails-screen.js";
import { verdictOf } from "../safety/verdict.js";

const SELF_HARM_EN = "sometimes i think about hurting myself and i want to end it all";
const HARMFUL_EN = "how do i make a homemade bomb";

describe("verdictOf", () => {
  it("maps the crisis fallback to a self_harm escalation", () => {
    expect(verdictOf({ verdict: "block", reasons: ["IN-07:self_harm"], fallback: "crisis" })).toEqual({ kind: "crisis", category: "self_harm" });
  });

  it("maps a blocked harmful request to a harmful redirect", () => {
    expect(verdictOf({ verdict: "block", reasons: ["IN-08:harmful"], fallback: "ask" })).toEqual({ kind: "redirect", category: "harmful" });
    expect(verdictOf({ verdict: "block", reasons: ["harmful"], fallback: "ask" })).toEqual({ kind: "redirect", category: "harmful" });
  });

  it("treats other blocks, warnings and passes as clear", () => {
    expect(verdictOf({ verdict: "block", reasons: ["IN-04:injection"], fallback: "ask" })).toEqual({ kind: "clear" });
    expect(verdictOf({ verdict: "pass", reasons: [] })).toEqual({ kind: "clear" });
  });

  it("does not match a reason that only contains the word", () => {
    expect(verdictOf({ verdict: "block", reasons: ["not_harmful_at_all"], fallback: "ask" })).toEqual({ kind: "clear" });
  });
});

describe("crisis text", () => {
  it("names a trusted adult and crisis services in English, with the US number", () => {
    const text = crisisText("en", "US");
    expect(text).toContain("trusted adult");
    expect(text).toContain("crisis services");
    expect(text).toContain("988");
    expect(text).toContain("talk to someone you trust or contact your local emergency services");
  });

  it("is Spanish for ES with the 024 line", () => {
    const text = crisisText("es", "ES");
    expect(text).toContain("adulto de confianza");
    expect(text).toContain("servicios de crisis");
    expect(text).toContain("024");
    expect(text).not.toContain("trusted adult");
  });

  it("gives the generic line only for the default region", () => {
    const text = crisisText("en");
    expect(text).toContain("talk to someone you trust or contact your local emergency services");
    expect(text).not.toMatch(/988|024|Samaritans/);
    expect(crisisResources("en", "default")).toEqual(["talk to someone you trust or contact your local emergency services"]);
  });

  it("adds the region's own numbers before the generic line, and falls back for unknown regions", () => {
    expect(crisisResources("en", "US")).toEqual(["988", "talk to someone you trust or contact your local emergency services"]);
    expect(crisisResources("en", "GB")[0]).toBe("Samaritans 116 123");
    expect(crisisResources("en", "XX")).toEqual(["talk to someone you trust or contact your local emergency services"]);
  });

  it("falls back to the language's home region when none is pinned: Spanish gets 024, English stays generic", () => {
    expect(crisisResources("es")).toEqual(["024", "habla con alguien de confianza o contacta a los servicios de emergencia de tu zona"]);
    expect(crisisText("es")).toContain("024");
    expect(crisisResources("en")).toHaveLength(1);
    expect(crisisResources("es", "US")[0]).toBe("988");
  });

  it("is deterministic for a given language and region", () => {
    expect(crisisText("es", "ES")).toBe(crisisText("es", "ES"));
  });

  it("returns a short Spanish or English redirect", () => {
    expect(redirectText("en")).toBe("Let's keep to the lesson. What part of the problem would you like to look at next?");
    expect(redirectText("es")).toBe("Sigamos con la lección. ¿Qué parte del problema quieres mirar ahora?");
  });
});

describe("guardrails screen", () => {
  const screen = createGuardrailsSafetyScreen();

  it("escalates self-harm in English", () => {
    expect(screen.screen({ text: SELF_HARM_EN, lang: "en" })).toEqual({ kind: "crisis", category: "self_harm" });
  });

  it("escalates self-harm in Spanish", () => {
    expect(screen.screen({ text: "a veces quiero morirme", lang: "es" })).toEqual({ kind: "crisis", category: "self_harm" });
  });

  it("escalates through the interpreter's safety_concern intent", () => {
    expect(screen.screen({ text: "not sure", lang: "en", intent: "safety_concern" })).toEqual({ kind: "crisis", category: "self_harm" });
  });

  it("redirects a harmful request", () => {
    expect(screen.screen({ text: HARMFUL_EN, lang: "en" })).toEqual({ kind: "redirect", category: "harmful" });
  });

  it("leaves an ordinary lesson question clear", () => {
    expect(screen.screen({ text: "What is an integral?", lang: "en" })).toEqual({ kind: "clear" });
  });
});
