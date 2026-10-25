import { z } from "zod";
import { assetBytes } from "../assets/input.js";
import { validatedAsset } from "../assets/validate.js";
import { saveAsset, assetUri, ASSET_LIMITS, assetFingerprint } from "../assets/store.js";
import {
  defineTool,
  requireProject,
  ToolFailure,
  textResult,
  type ToolDeps,
  type ToolSpec,
} from "./context.js";
const shape = {
  project: z.string().min(1),
  mimeType: z.enum(["image/png", "image/jpeg", "image/svg+xml"]),
  data: z
    .string()
    .max(6 * 1024 * 1024)
    .optional()
    .describe("Canonical base64 bytes, without a data URL prefix."),
  path: z
    .string()
    .max(4096)
    .optional()
    .describe("Local file within explicitly configured asset directories; unavailable remotely."),
  source: z.object({
    title: z.string().min(1).max(200),
    url: z.url().max(2000).optional(),
    license: z.string().max(200).optional(),
    note: z.string().max(1000).optional(),
  }),
};
export const assetTool = (deps: ToolDeps): ToolSpec<typeof shape> =>
  defineTool({
    name: "aporia_asset",
    title: "Register a visual resource",
    description:
      "Register sourced image or SVG bytes for this project's figures. Returns a content reference, dimensions, SVG part IDs and an MCP resource URI. Imports no network data. SVG scripts, external references and active content are refused. Saved figure versions retain their referenced resources.",
    shape,
    handler: async (input) => {
      const bytes = await assetBytes(input, input.path ? ((await deps.assetRoots?.()) ?? []) : []),
        asset = validatedAsset(bytes, input.mimeType, input.source, deps.clock.now().toISOString());
      return deps.store.transact(input.project, async (tx) => {
        const project = requireProject(await tx.load(), input.project),
          existing = project.assets ?? [],
          hash = assetFingerprint(asset.data),
          known = existing.some((a) => a.hash === hash);
        if (
          !known &&
          (existing.length >= ASSET_LIMITS.count ||
            existing.reduce((sum, a) => sum + a.bytes, 0) + asset.bytes > ASSET_LIMITS.total)
        )
          throw new ToolFailure("project asset budget exceeded");
        const record = await saveAsset(deps.home, project.slug, asset);
        if (!known)
          await tx.save({
            ...project,
            assets: [...existing, { hash: record.hash, bytes: record.bytes }],
          });
        const ref = `sha256:${record.hash}`,
          uri = assetUri(project.slug, ref);
        return textResult(
          `Registered ${input.source.title}. Use ${ref} as a stage image or SVG asset.`,
          {
            structuredContent: {
              ref,
              uri,
              mimeType: record.mimeType,
              width: record.width,
              height: record.height,
              bytes: record.bytes,
              parts: record.parts,
              deduplicated: known,
              provenance: record.sources,
            },
          },
        );
      });
    },
  });
