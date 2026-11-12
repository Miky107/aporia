# Sourced visual resources

Use a real image or SVG when the object of study benefits from its actual
appearance. Search and verify a suitable source before importing it; an image
is evidence of appearance, not proof of the surrounding explanation. Preserve
provenance and licensing. Do not replace a source image with invented anatomy,
measurements or labels. Put authored labels and accessible names in the reader's
language. Keep the explanation in chat.

Call `aporia_asset` with `project`, `mimeType`, `source: {title, url?, license?,
note?}` and exactly one of `data` (canonical base64 bytes) or `path` (an absolute
accessible file). The server imports no URL itself. File paths work only in
explicitly configured local asset directories; remote clients use bytes.
`APORIA_ASSET_ROOTS` is a JSON array of absolute directories for the local server.

The result includes a `sha256:` reference, an MCP resource URI, dimensions,
provenance and the SVG's part identifiers. Reimporting the same content reuses
its bytes within the project. Saved figure versions retain their resources;
closing a view releases its runtime allocations without deleting saved sources.
No new persistent browser image or typography cache is installed.
In a programmed composition, declare the references in the sandbox primitive's
`assets` array. `ctx.assets[reference]` contains the loaded data URL and is also
available to `ctx.stage.mount`. Resource loading completes before readiness;
it has a separate budget from execution of the program's setup function.

A stage `image` node uses `{asset: reference, width, height}`. A `svg` node uses
the same reference and may declare `assetParts: [id, ...]` for explicit visual
correspondences. A part is addressed as `<stage>.<node>.<part>`. Verify that the
chosen marks refer to the intended source structures. Imported SVG fragments
receive separate DOM ids for each copy, so their masks and gradients cannot
accidentally affect another figure.

SVG is deliberately bounded and passive: no scripts, event handlers, external
references, stylesheets, processing instructions or doctypes. Use presentation
attributes, a numeric viewBox and unique simple part ids. If a source requires
unsupported features, convert it to a suitable passive SVG or use a sourced
raster image. Do not bypass the checks by placing active markup in a sandbox.

Preview with the owning `project` so the same saved resources are loaded. Inspect
crop, aspect ratio, image detail, contrast and attached marks at desktop and
390 px, light and dark. Check live updates and reuse in a saved version. A source
thumbnail, a successful import or an asset hash is not a visual review.

## Geometric part anchors

Declare visible geometric identities in `assetParts` before referring to them.
Anchors measure paths, rectangles, circles, ellipses, lines, polygons, groups and
visible `use` instances, including their transforms and viewBox mapping.
The outer imported asset preserves its intrinsic aspect with `xMidYMid meet`;
nested SVG viewports retain their authored policy. Use the stage node's affine
transform or independent scales when intentional stretching is the relationship
being explained. A root id identifies its inner artwork so it can move like
other parts. Numeric pixel dimensions gain an equivalent explicit viewBox.
Definitions do not occupy the drawing until instantiated. Name each visible
instance when a shared definition is reused; its definition id is not a unique
screen location. Bounds describe geometric ink, excluding stroke and filter
padding. Imported text has no font-independent geometric bounds: use a stage text
node or mathematical typography when the explanation needs measured text anchors.
An unmeasurable part is refused instead of inventing a location. Inspect clipping
and overlapping marks at intermediate poses as well as the endpoints.

Paint opacity uses numeric values, percentages or inheritance keywords. Runtime
CSS calculations in opacity attributes are unsupported; resolve them to explicit
values before registering the artwork. This keeps construction and final paint
consistent across the browser and preview renderer.
