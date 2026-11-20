import { sceneAssets } from "../assets/store.js";
import { stagePreview } from "../preview/stage.js";
import { requireStageResources } from "./stage-resources.js";
import { presentationOf } from "@aporia/scene-runtime";
import { draftHash } from "./figure-review.js";
import { compositionNotice, segmentingNotice } from "./preview-review.js";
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
  project: z.string().optional().describe("Project owning any referenced visual assets."),
  presentation: z.string().min(1).optional(),
  transition: z
    .object({ from: z.string().min(1), to: z.string().min(1), progress: z.number().min(0).max(1) })
    .optional(),
  render: z
    .boolean()
    .default(true)
    .describe(
      "False returns only the normalized draft identity for a separate browser inspection. It renders no image and is not visual verification.",
    ),
  spec: z.record(z.string(), z.unknown()).optional(),
  scene: z.string().min(1).optional(),
  width: z.number().int().min(320).max(1600).default(640),
  height: z
    .number()
    .int()
    .min(240)
    .max(1000)
    .default(400)
    .describe(
      "Preview viewport only; it does not set the published widget's height. Check the actual inline layout when a composition needs extra room.",
    ),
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
      await requireStageResources(
        spec,
        input.project ? { home: deps.home, project: input.project } : undefined,
      );
      checkPresentation(spec, input);
      const png = await renderPreview(spec, input, deps.home);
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
            ...(input.presentation ? { presentation: input.presentation } : {}),
            ...(input.transition ? { transition: input.transition } : {}),
          },
        },
        content: [
          {
            type: "text",
            text: [
              "Draft preview only. Inspect the image; fix visual problems before showing the same spec. This is not an aesthetic approval.",
              compositionNotice(checked.spec),
              segmentingNotice(checked.spec),
            ]
              .filter(Boolean)
              .join("\n\n"),
          },
          { type: "image", data: Buffer.from(png).toString("base64"), mimeType: "image/png" },
        ],
      };
    },
  });

function checkPresentation(spec: unknown, input: Input): void {
  if (input.presentation && input.transition)
    throw new ToolFailure("choose a state or a transition sample");
  const presentation = presentationOf(spec);
  const ids = [input.presentation, input.transition?.from, input.transition?.to].filter(
    (id): id is string => id !== undefined,
  );
  if (ids.some((id) => !Object.hasOwn(presentation?.states ?? {}, id)))
    throw new ToolFailure("unknown preview presentation state");
}

async function renderPreview(spec: unknown, input: Input, home: string): Promise<Uint8Array> {
  const rendered = renderScene(previewState(spec, input), {
    width: input.width,
    height: input.height,
    locale: input.locale,
    params: input.set ?? {},
    revealed: input.revealed ? ["prediction", "answer"] : [],
    reducedMotion: true,
  });
  let tree = rendered.tree;
  if (rendered.externals.length) {
    try {
      tree = await stagePreview(rendered, spec, {
        locale: input.locale,
        theme: input.theme,
        ...(input.project ? { assets: await sceneAssets(home, input.project, spec) } : {}),
        ...(input.presentation ? { presentation: input.presentation } : {}),
        ...(input.transition ? { transition: input.transition } : {}),
      });
    } catch (error) {
      throw new ToolFailure(error instanceof Error ? error.message : String(error));
    }
  }
  if (rendered.degradation.rung !== "none")
    throw new ToolFailure(
      `preview degraded (${rendered.degradation.rung}): ${rendered.degradation.reasons.join("; ").slice(0, 1200)}; repair the draft before showing it`,
    );
  return previewPng(toSvgString(tree), input.theme);
}

function previewState(spec: unknown, input: Input): unknown {
  const id = input.presentation ?? input.transition?.to,
    presentation = presentationOf(spec);
  return id && presentation
    ? { ...(spec as Record<string, unknown>), presentation: { ...presentation, initial: id } }
    : spec;
}
