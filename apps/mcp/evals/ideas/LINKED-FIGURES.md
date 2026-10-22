# Linked figure reproductions

Two authored scenes reproduce the old photonics and MLIR mockups through the
existing sandbox engine. They are scene programs, not topic-specific branches in
the renderer. All geometry and code are local; no screenshot is used as artwork.
The regular widget supplies controls, persistence, reveal and parameter updates.

Run `pnpm --dir apps/mcp exec tsx scripts/eval-ideas.ts`, then the development
host. This submits the complete corpus through the real MCP server, records
synthetic evaluation predictions and saves accepted specs under
`.tmp/ideas-gallery`. The corpus now contains 24 cases. Synthetic predictions
exercise the reveal gate; they do not stand in for a learner's response.

| Fixture           | What changes together                                                   | Reader controls                                        |
| ----------------- | ----------------------------------------------------------------------- | ------------------------------------------------------ |
| `ring-experiment` | Isometric device, gap, heater, spectrum, resonance and extinction       | Power and gap sliders below the drawing                |
| `mlir-transform`  | Payload IR, transform script, linked marks, handle status and tile grid | Tile size below; point, drag or use arrows on the grid |

The ring reproduces the mock's illustrative all-pass model. At 0 mW and 260 nm
it reports 1548 nm and approximately 6.69 dB extinction. At 200 nm the unheated
model is critically coupled. At 7.5 mW and 200 nm it reports approximately
1549.990 nm and 10.08 dB. Geometry exaggerates dimensions; it is an isometric
SVG drawing, not an orbitable 3D scene or a calibrated fabrication simulation.

The MLIR example generates illustrative IR for a fixed 128 × 128 matrix
multiplication. It does not invoke `mlir-opt` or verify a compiler execution.
Changing tile size changes constants, slice types, loop steps, geometry and tile
count. Selection uses matrix coordinates `i` and `j`, preserving its physical
location when tile size changes. Long code scrolls horizontally without shrinking
its type; scroll position survives other figure updates.

## Conversational progression

`stage` is an authored parameter without a reader control. The agent changes it
with `aporia_update set` on the same figure after interpreting the conversation.
These examples demonstrate updates; they do not implement an autonomous tutor.

- Ring stages 0–3: ambient, critical coupling, heater, stored-energy emphasis.
- MLIR stages 1–4: payload, match, tiling, consumed handle.

For example, update MLIR with `set: {stage: 2}` to connect the match and its
payload operation; then `set: {stage: 3, tile: 2}` to show 64 × 64 tiles. There is
no autoplay, learner-facing stage picker or explanation form inside the figure.
The harness exercises each state through the actual update tool and saves it in
`.tmp/ideas-gallery/states` for inspection in the development host.

## Verification

- 24 cases accepted, revealed and updated through the real MCP server.
- Seven composition tests cover optical operating points, withholding, changed IR,
  tile consistency, keyboard selection, pointer drags and preserved code scroll.
- Browser captures cover both scenes before/after reveal and all eight named
  states in light/dark and desktop/390 px layouts: 48 combinations.
- Manual visual review includes split photonics, dark mobile labels, MLIR linked
  marks, narrow code overflow, consumed handles and the complete mobile grid.
- Actual browser interactions verified tile-size changes, clicking and successive
  keyboard moves while retaining focus. The desktop automation could not safely
  dispatch a drag across fractional nested-iframe coordinates; the pointer drag
  handler is present, but that gesture is not claimed as browser-verified.

Mobile inspection exposed a general shell bug: sandbox content was measured up
to 4000 px, but the shell clipped it at 1200 px. The shell now uses the protocol's
shared height ceiling so tall stacked figures place their controls after the full
scene. The widget test suite and build pass with that correction.

Representative captures: [photonics](screenshots/ring-experiment-desktop.png),
[MLIR match](screenshots/mlir-match-desktop.png),
[MLIR mobile](screenshots/mlir-transform-mobile.png).
