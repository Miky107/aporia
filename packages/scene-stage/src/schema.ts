import { z } from "zod";

export const STAGE_LIMITS = {
  nodes: 400,
  points: 50_000,
  depth: 12,
  samples: 4096,
  spatialViews: 4,
  height: 4000,
} as const;
const id = z.string().regex(/^[A-Za-z][\w-]{0,60}$/);
const partRef = z.string().regex(/^[A-Za-z][\w-]{0,60}(?:\.[A-Za-z][\w-]{0,60})?$/);
const num = z.union([z.number(), z.string().min(1).max(400)]);
const point = z.array(num).min(2).max(3);
const anchor = z.object({
  target: partRef,
  at: z.enum(["center", "top", "bottom", "left", "right"]).default("center"),
});
export const NodeSchema = z
  .object({
    id,
    kind: z.enum([
      "group",
      "tracker",
      "number",
      "rect",
      "circle",
      "ellipse",
      "line",
      "arrow",
      "polygon",
      "path",
      "text",
      "math",
      "matrix",
      "axes",
      "plot",
      "area",
      "vectorField",
      "trace",
      "space3d",
      "image",
      "svg",
      "primitive",
      "outline",
      "underline",
      "brace",
    ]),
    project: z
      .object({
        space: id,
        object: id.optional(),
        point: z.tuple([num, num, num]).optional(),
        anchor: z.enum(["origin", "center", "top", "bottom", "left", "right"]).default("origin"),
        margin: z.number().min(0).max(1000).default(8),
        offset: z.tuple([z.number(), z.number()]).default([0, 0]),
      })
      .refine(
        (p) => p.anchor === "origin" || p.point === undefined,
        "use a point or a geometry anchor, not both",
      )
      .optional(),
    parent: id.optional(),
    coordinates: id.optional(),
    units: z.enum(["world", "screen"]).optional(),
    copyOf: id.optional(),
    viewport: id.optional(),
    label: z.string().max(200).optional(),
    selectable: z.boolean().default(false),
    definition: z.boolean().default(false),
    x: num.default(0),
    y: num.default(0),
    z: num.default(0),
    scaleX: num.default(1),
    scaleY: num.default(1),
    scaleZ: num.default(1),
    rotate: num.default(0),
    opacity: num.default(1),
    visible: num.default(1),
    width: num.default(40),
    height: num.default(40),
    radius: num.default(10),
    role: z.string().max(60).default("ink"),
    fill: z.boolean().default(false),
    strokeWidth: num.default(1.5),
    draw: num.default(1),
    fillProgress: num.default(1),
    growth: num.default(1),
    growthOrigin: z.enum(["center", "top", "bottom", "left", "right"]).default("center"),
    trimStart: num.default(0),
    trimEnd: num.default(1),
    window: z.number().positive().max(60).default(5),
    emphasis: num.default(0),
    value: z.union([num, z.array(num).min(2).max(16)]).default(0),
    deformation: z.array(z.string().max(400)).min(2).max(3).optional(),
    affine: z.tuple([num, num, num, num, num, num]).optional(),
    text: z.string().max(2000).optional(),
    fontSize: num.default(18),
    tex: z.string().max(12000).optional(),
    parts: z.record(id, z.string().max(4000)).optional(),
    values: z
      .array(z.array(z.union([z.number(), z.string().max(300)])).max(40))
      .max(40)
      .optional(),
    points: z.array(point).max(STAGE_LIMITS.points).optional(),
    d: z.string().max(60000).optional(),
    expr: z.string().max(400).optional(),
    map: z.array(z.string().max(400)).min(2).max(3).optional(),
    domain: z.tuple([z.number(), z.number()]).default([-2, 2]),
    range: z.tuple([z.number(), z.number()]).default([-2, 2]),
    resolution: z.number().int().min(2).max(4096).default(100),
    rows: z.number().int().min(1).max(40).default(4),
    columns: z.number().int().min(1).max(40).default(4),
    from: anchor.optional(),
    to: anchor.optional(),
    clip: id.optional(),
    mask: id.optional(),
    layout: z
      .object({
        mode: z.enum(["row", "column", "grid", "overlay"]),
        gap: z.number().default(12),
        columns: z.number().int().min(1).default(2),
      })
      .optional(),
    place: z
      .object({
        target: partRef,
        side: z.enum(["top", "bottom", "left", "right"]),
        gap: z.number().default(12),
      })
      .optional(),
    drag: z
      .object({
        x: z
          .string()
          .regex(/^[A-Za-z_]\w*$/, "drag requires a parameter name without a dollar prefix")
          .optional(),
        y: z
          .string()
          .regex(/^[A-Za-z_]\w*$/, "drag requires a parameter name without a dollar prefix")
          .optional(),
        min: z.number().default(-1e6),
        max: z.number().default(1e6),
        step: z.number().nonnegative().default(1),
      })
      .optional(),
    manipulate: z
      .array(
        z.object({
          object: id,
          axis: z.enum(["x", "y", "z"]),
          param: z.string().regex(/^[A-Za-z][\w]*$/),
          label: z.string().min(1).max(200),
          min: z.number().default(-1e6),
          max: z.number().default(1e6),
          step: z.number().nonnegative().default(0),
        }),
      )
      .max(100)
      .optional(),
    scene: z.record(z.string(), z.unknown()).optional(),
    primitive: z.record(z.string(), z.unknown()).optional(),
    asset: z.string().max(100).optional(),
    assetParts: z.array(id).max(400).optional(),
    source: partRef.optional(),
  })
  .strict();
export const ViewportSchema = z.object({
  id,
  box: z.tuple([z.number(), z.number(), z.number().positive(), z.number().positive()]),
  mode: z.enum(["2d", "3d"]).default("2d"),
  center: z.tuple([z.number(), z.number()]).default([0, 0]),
  scale: z.number().positive().default(1),
  fit: z
    .object({
      objects: z.array(partRef).min(1).max(400),
      margin: z.number().min(0).max(1000).default(24),
    })
    .optional(),
  camera: z
    .object({
      position: z.tuple([z.number(), z.number(), z.number()]),
      target: z.tuple([z.number(), z.number(), z.number()]),
      quaternion: z
        .tuple([z.number(), z.number(), z.number(), z.number()])
        .refine((q) => q.some((v) => v !== 0), "zero quaternion")
        .optional(),
      distance: z.number().positive().optional(),
      fov: z.number().min(1).max(170).default(45),
    })
    .optional(),
  projection: z.enum(["orthographic", "perspective"]).default("orthographic"),
});
export const StageSchema = z.object({
  viewBox: z
    .tuple([z.number().positive().max(4000), z.number().positive().max(4000)])
    .default([640, 400]),
  responsive: z.boolean().default(true),
  clock: id.optional(),
  palette: z
    .record(
      z.string().regex(/^[A-Za-z][\w-]{0,40}$/),
      z.union([
        z.string().regex(/^#[a-f\d]{6}$/i),
        z.object({
          light: z.string().regex(/^#[a-f\d]{6}$/i),
          dark: z.string().regex(/^#[a-f\d]{6}$/i),
        }),
      ]),
    )
    .refine((p) => Object.keys(p).length <= 16)
    .optional(),
  nodes: z.array(NodeSchema).min(1).max(STAGE_LIMITS.nodes),
  viewports: z.array(ViewportSchema).max(12).optional(),
  caption: z.string().max(200).optional(),
  fallback: z.string().max(500).optional(),
  bindings: z
    .array(
      z.object({
        target: id,
        property: z.string().max(60),
        expr: z.string().max(400),
        sources: z.record(
          z.string().regex(/^[A-Za-z][\w]*$/),
          z.object({
            node: id,
            property: z.string().max(60),
            index: z.number().int().min(0).max(15).optional(),
          }),
        ),
      }),
    )
    .max(1024)
    .default([]),
});
export type StageSpec = z.infer<typeof StageSchema>;
export type StageNode = z.infer<typeof NodeSchema>;
export type StageViewport = z.infer<typeof ViewportSchema>;
export type Num = z.infer<typeof num>;
