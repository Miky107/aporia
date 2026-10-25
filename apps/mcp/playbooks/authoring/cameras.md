# Framing and linked views

Use a camera change to connect scales or expose a relevant relationship. A
selection is not automatically a request to fly somewhere. Keep selection,
agent emphasis and camera framing separate. An overview/detail sequence must
also reconstruct either endpoint directly when reopened.

## Native 2D viewports

A stage may declare `viewports` with `{id, box: [x, y, width, height], center?, scale?}`.
A node's `viewport` chooses its view; children inherit that choice. Without an
explicit viewport, the main view uses ordinary pixel coordinates. Explicit
views default to a center at [0, 0]. Narrow compositions stack their panels;
inspect both the stacked and side-by-side arrangement.

A presentation state's `stageCameras` maps `<primitive>.<viewport>` to
`{center: [x, y], scale}`. Each state gives absolute values. Choreography can
address `<primitive>._camera.<viewport>` with `value` (center) and `scaleX` (zoom).
Keep zoom positive. `ctx.stage.fit2d(bounds, viewport, margin)` computes a pose
from measured geometry; camera movement must not change the mathematical model.

## Existing 3D views

A space3d camera cue uses `objects` to frame transformed visible geometry, with
optional `padding`, `duration`, `position` and `target`. Empty objects restore
an overview. A reader selection highlights without forcing a camera move.
Camera and size changes must keep linked labels attached to their objects.

For a programmed SVG/Three.js composition, share the actual data and ids. Project
3D positions through the camera into screen coordinates for a handoff, rather
than guessing matching screen positions. Recompute after camera and size changes.
Use a precise correspondence between the pointer gesture and its parameter;
a grab must begin at the displayed appearance.

## Lifecycle and review

Preserve the view through theme and size changes, pause offscreen motion and
release replaced geometry, materials, buffers, observers and listeners. Store
only definitions and final view state, not frames or GPU buffers. Reduced motion
applies the same final view without its flight.

WebGL needs the host's real browser for review. An isometric SVG or object table
is a fallback, not evidence that the 3D scene rendered correctly. Inspect the
actual object from relevant directions, with labels and clipping, on desktop
and at 390 px. Distinguish a narrow layout test from a real mobile-device test.
