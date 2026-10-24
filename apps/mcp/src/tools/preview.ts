import { draftHash } from "./figure-review.js";
import { compositionNotice } from "./preview-review.js";
import { z } from "zod";
import { renderScene, toSvgString } from "@aporia/scene-runtime";
import { previewPng } from "../preview/png.js";
import { ensureRenderers } from "../scenes/renderers.js";
import { checkedSpec, problemsText } from "../scenes/validate.js";
import { questionOf, withheldSpec } from "../scenes/truth.js";
import { TOOL } from "../shared/types.js";
import {
  defineTool,
  ToolFailure,
  type ToolDeps,
  type ToolSpec,
  type ToolResult,
} from "./context.js";

const shape = {
  render: z
    .boolean()
    .default(true)
    .describe(
      "False returns only the normalized draft identity for a separate browser inspection. It renders no image and is not visual verification.",
    ),
  spec: z.record(z.string(), z.unknown()).optional(),
  scene: z.string().min(1).optional(),
  width: z.number().int().min(320).max(1600).default(640),
  height: z.number().int().min(240).max(1000).default(400),
  locale: z
    .string()
    .default("en")
    .describe(
      "Preferred response language as a BCP-47 tag. Pass explicitly; preview has no project locale to inherit.",
    ),
  theme: z.enum(["light", "dark"]).default("light"),
  revealed: z.boolean().default(false),
  set: z.record(z.string(), z.number()).optional(),
};

type Input = z.infer<z.ZodObject<typeof shape>>;

function draftOf(deps: ToolDeps, input: Input): unknown {
  if ((input.spec === undefined) === (input.scene === undefined))
    throw new ToolFailure("pass exactly one of spec or scene");
  if (input.scene === undefined) return input.spec;
  const library = deps.library.get(input.scene);
  if (library === undefined) throw new ToolFailure("unknown library scene");
  return library.spec;
}

function identityResult(spec: unknown, locale: string): ToolResult {
  return {
    content: [
      {
        type: "text",
        text: "Draft identity only. No image rendered or visually inspected; use an actual browser for external engines.",
      },
    ],
    structuredContent: { draftHash: draftHash(spec, locale), rendered: false },
  };
}

export const previewTool = (deps: ToolDeps): ToolSpec<typeof shape> =>
  defineTool({
    name: TOOL.preview,
    title: "Inspect a figure draft",
    description:
      "Render a draft as a PNG for your visual inspection BEFORE aporia_show or an aporia_update patch. Saves nothing and opens no figure card. Inspect hierarchy, spacing, labels and whether the mechanism is visible. Preview the initial state and revealed state, and representative set values. External 3D/sandbox engines require actual browser inspection; consult aporia_guide inspection for host capabilities.",
    shape,
    handler: async (input) => {
      const draft = draftOf(deps, input);
      await ensureRenderers();
      const checked = checkedSpec(draft);
      if (checked.problems.length > 0)
        throw new ToolFailure(problemsText(checked.problems, checked.spec));
      if (!input.render) return identityResult(checked.spec, input.locale);
      const spec =
        !input.revealed && questionOf(checked.spec) ? withheldSpec(checked.spec) : checked.spec;
      const rendered = renderScene(spec, {
        width: input.width,
        height: input.height,
        locale: input.locale,
        params: input.set ?? {},
        revealed: input.revealed ? ["prediction", "answer"] : [],
        reducedMotion: true,
      });
      if (rendered.externals.length > 0)
        throw new ToolFailure(
          "external 3D/sandbox engines require actual browser inspection; consult aporia_guide inspection",
        );
      if (rendered.degradation.rung !== "none")
        throw new ToolFailure("preview degraded; repair the draft before showing it");
      const png = await previewPng(toSvgString(rendered.tree), input.theme);
      return {
        structuredContent: {
          draftHash: draftHash(checked.spec, input.locale),
          configuration: {
            width: input.width,
            height: input.height,
            locale: input.locale,
            theme: input.theme,
            revealed: input.revealed,
            set: input.set ?? {},
          },
        },
        content: [
          {
            type: "text",
            text: [
              "Draft preview only. Inspect the image; fix visual problems before showing the same spec. This is not an aesthetic approval.",
              compositionNotice(checked.spec),
            ]
              .filter(Boolean)
              .join("\n\n"),
          },
          { type: "image", data: Buffer.from(png).toString("base64"), mimeType: "image/png" },
        ],
      };
    },
  });
