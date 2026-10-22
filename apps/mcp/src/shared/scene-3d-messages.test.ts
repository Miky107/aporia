import { MESSAGES } from "@aporia/scene-3d";
import { describe, expect, it } from "vitest";
import { SCENE_3D_MESSAGES } from "./scene-3d-messages.js";

describe("scene-3d catalog mirror", () => {
  it("holds the engine's MESSAGES key for key and word for word", () => {
    expect(SCENE_3D_MESSAGES).toEqual(MESSAGES);
  });
});
