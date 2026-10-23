import { describe, expect, it } from "vitest";
import { MODE_CUES, inferenceText, inferMode, normalize } from "./mode-signals.js";
import { MODE_NAMES } from "./types.js";

describe("inferMode", () => {
  it.each([
    ["Explain this paper", "learn"],
    ["I want to test a hypothesis; now I want to understand this paper", "learn"],
    ["No quiero formular una hipótesis; explícame este paper", "learn"],
    ["Explain this paper; I want to generate new hypotheses", "discover"],
    ["Explícame este paper", "learn"],
    ["Teach me the mechanism described in this paper", "learn"],
    ["Quiero entender el paper de attention", "learn"],
    ["Quiero estudiar este paper", "learn"],
    ["Ya entendí el paper; quiero formular una hipótesis", "discover"],
    ["Ya no quiero entender el paper, quiero generar nuevas ideas", "discover"],
    ["Quiero entender esta hipótesis", "learn"],
    ["I want to understand the photonics paper", "learn"],
    ["Quiero entender por qué falla mi consulta SQL", "diagnose"],
    ["Quiero entender las sumas de Riemann", "learn"],
    ["I want to learn how a transistor works", "learn"],
    ["¿Por qué falla mi build en CI?", "diagnose"],
    ["TypeError: cannot read properties of undefined (reading 'map')", "diagnose"],
    ["my tests keep failing after the upgrade", "diagnose"],
    ["Mi planta no funciona bien, tiene síntomas raros", "diagnose"],
    ["¿Qué pregunta vale la pena investigar en transporte?", "discover"],
    ["Is this idea new? I read a paper on sparse attention", "discover"],
    ["Tengo una idea vaga para una historia de fantasmas", "create"],
    ["I want to write a short story about my grandmother", "create"],
    ["Quiero diseñar un actuador que lance pelotas a 5 m", "build"],
    ["The shelf must meet a requirement of 20 kg", "build"],
  ] as const)("reads %s as %s", (goal, mode) => {
    expect(inferMode(goal).mode).toBe(mode);
  });

  it("falls back to learn when nothing matches, and says so", () => {
    const inferred = inferMode("las mareas");
    expect(inferred).toEqual({ mode: "learn", signal: "no signal matched; learn is the default" });
    expect(inferenceText(inferred)).toContain("learn is the default");
  });

  it("keeps the history of Rome out of create, and names the words that chose a mode", () => {
    expect(inferMode("Quiero entender la historia de Roma").mode).toBe("learn");
    const inferred = inferMode("¿Por qué falla el login?");
    expect(inferenceText(inferred)).toBe(
      'Mode inferred: diagnose, from "falla" (an error, a failure or a symptom).',
    );
  });

  it("normalizes accents, inverted marks and case", () => {
    expect(normalize("¿Por QUÉ diseño?")).toBe("por que diseno?");
  });

  it("gives the Skill one cue per mode", () => {
    expect(MODE_CUES.map((c) => c.mode).sort()).toEqual([...MODE_NAMES].sort());
  });
});
