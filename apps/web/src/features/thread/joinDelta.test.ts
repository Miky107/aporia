import { describe, expect, it } from "vitest";

import { joinDelta } from "./joinDelta";

describe("joinDelta", () => {
  it("separates a sentence that follows a finished one with a space", () => {
    expect(joinDelta("Think about it.", "What do you expect?")).toBe(
      "Think about it. What do you expect?",
    );
  });

  it("separates a sentence that opens with a Spanish question or exclamation mark", () => {
    expect(joinDelta("Piensa en esto.", "¿Qué ves?")).toBe("Piensa en esto. ¿Qué ves?");
    expect(joinDelta("Muy bien.", "¡Sigue!")).toBe("Muy bien. ¡Sigue!");
  });

  it("keeps a closing quote with the sentence end", () => {
    expect(joinDelta('He said "go."', " Then left.")).toBe('He said "go." Then left.');
    expect(joinDelta('He said "go."', "Then left.")).toBe('He said "go." Then left.');
  });

  it("keeps mid-sentence chunks and digits glued", () => {
    expect(joinDelta("The value is 3.", "14")).toBe("The value is 3.14");
    expect(joinDelta("Hola", " mundo")).toBe("Hola mundo");
    expect(joinDelta("Hola", "mundo")).toBe("Holamundo");
  });
});
