import {
  CanvasTexture,
  Color,
  LinearFilter,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  type Object3D,
} from "three";
import type { MaterialKit } from "../render/materials.js";
import type { GeometryMap } from "../scene/types.js";

const FONT_PX = 64;
const PAD_PX = 12;
export const LABEL_FONT = `600 ${String(FONT_PX)}px Manrope, system-ui, sans-serif`;
/** World height of every label; its width follows the text. */
const LABEL_HEIGHT = 0.3;

/** A canvas with the text drawn, or undefined where there is no 2D canvas (node, jsdom). */
function textCanvas(text: string, color: string): HTMLCanvasElement | undefined {
  if (typeof document === "undefined") return undefined;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;
  ctx.font = LABEL_FONT;
  canvas.width = Math.ceil(ctx.measureText(text).width) + PAD_PX * 2;
  canvas.height = FONT_PX + PAD_PX * 2;
  ctx.font = LABEL_FONT;
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(text, PAD_PX, canvas.height / 2);
  return canvas;
}

/** Text sprite that always faces the camera. Generated texture, never external. */
export function buildLabel(g: GeometryMap["label"], kit: MaterialKit): Object3D {
  const canvas = textCanvas(g.text, `#${new Color(kit.look.color).getHexString()}`);
  const material = new SpriteMaterial({
    transparent: true,
    depthWrite: false,
    opacity: kit.look.opacity,
  });
  if (canvas) {
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.minFilter = LinearFilter;
    material.map = texture;
  }
  const sprite = new Sprite(material);
  const aspect = canvas ? canvas.width / canvas.height : Math.max(1, g.text.length * 0.6);
  sprite.scale.set(LABEL_HEIGHT * aspect, LABEL_HEIGHT, 1);
  sprite.userData["text"] = g.text;
  return sprite;
}
