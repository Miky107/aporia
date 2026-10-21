import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { threadStore } from "../thread/threadStore";
import { askFrom, COMPOSER_INPUT_ID, focusComposer } from "./composerFocus";

function mountInput(): HTMLInputElement {
  const input = document.createElement("input");
  input.id = COMPOSER_INPUT_ID;
  document.body.append(input);
  return input;
}

describe("composer focus", () => {
  beforeEach(() => {
    threadStore.setState({ askFromId: null });
  });

  afterEach(() => {
    document.body.replaceChildren();
  });

  it("focuses the composer input when it is mounted", () => {
    const input = mountInput();

    focusComposer();

    expect(document.activeElement).toBe(input);
  });

  it("does nothing when the composer is not mounted", () => {
    expect(() => {
      focusComposer();
    }).not.toThrow();
  });

  it("asks from a figure and moves focus to the composer", () => {
    const input = mountInput();

    askFrom("moment-1");

    expect(threadStore.getState().askFromId).toBe("moment-1");
    expect(document.activeElement).toBe(input);
  });
});
