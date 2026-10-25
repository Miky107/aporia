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
