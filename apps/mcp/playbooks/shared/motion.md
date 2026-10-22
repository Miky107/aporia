# Author continuity, not decoration

Use motion when it exposes a correspondence, construction, change of scale or
mechanism. Keep the same example, data, object identities and visual roles as its
representation changes. The conversation chooses the pedagogical state; a tap,
a drag or an animation finishing is not evidence of understanding.

## Agent-owned states

A scene may declare `presentation: {initial, states}`. `states` maps internal ids
to `{params?, focus?, cameras?}`. Call `aporia_update` with `presentation: "id"`
to apply a named state on the same figure. Unknown states are refused. A figure
with an open prediction must be recorded and revealed before changing states;
omit a prediction question for direct explanation or free exploration.

Give teaching-only numeric parameters `owner: "agent"` in their declarations,
for example `{init: 0, range: [0, 2], owner: "agent"}`. They create no implied
controls and cannot be attached to reader interactions. Physical/computational
parameters remain reader-owned. State names are internal ids, not UI labels.
Specify every presentation-controlled parameter needed for each end state;
states are absolute descriptions, not instructions to increment previous values.

`cameras` maps a space3d primitive id to a cue with `objects` (object ids in that
space), optional `padding` (1–4), and `duration` in milliseconds (0–5000). The
camera fits transformed visible bounds at the current viewport aspect. Explicit
numeric `position` and `target` triples may override the fit. Selection highlights
without moving the camera; `focus` retains its existing highlight/aim behavior.
An overview state can frame the whole assembly again. Restore a stored view
without replaying its flight.

## Choreograph different representations in one sandbox

Use one authored sandbox with `libs: [three]` for a cinematic SVG↔WebGL handoff.
Share the actual data and identity mapping between the views. Project a 3D point
through the Three.js camera into screen coordinates for SVG marks/labels, using
the current viewport size. Recompute projections on camera and size changes.
Interpolate explicit corresponding positions, scales and opacity. For matching
paths, `ctx.motion.samplePath(points, count)` resamples by arc length and
`ctx.motion.interpolate(from, to, progress)` interpolates equal numeric topology.
For unlike shapes, choreograph separation, movement and a handoff; do not invent
an arbitrary text-to-mesh correspondence or imply a projection preserves every
property of the original object.

`ctx.presentation` is the current state id, including on first mount.
`ctx.onPresentation(({id, from, animate}) => ...)` receives subsequent changes.
Always implement a direct draw of every final state before adding its animation.
For `animate: false`, seek to the endpoint. On a change during motion, start from
the currently drawn pose. The runtime cancels prior motion before this callback.

`ctx.motion.timeline({duration, easing?, apply})` returns `play({from?, to?})`,
`seek(progress)`, `cancel()`, `progress()` and `dispose()`. Progress is 0–1;
easing is `linear` or `smooth`. Reuse a timeline, or dispose the old one before
creating another. `play()` continues from current progress; `seek()` reconstructs
without scheduling frames. Keep transient drawing interpolation separate from
model params, readouts and the person's recorded actions. Compute readouts from
the actual model; never publish every animation frame as a gesture or prediction.

Motion pauses while the slot is outside the viewport. Reduced motion applies the
same final state immediately. Use `ctx.onVisibility` to pause additional loops,
and `ctx.onDispose` (or return cleanup from setup) to release Three.js resources,
observers, listeners and custom frames. No automatic idle rocking.

## Reopen and inspect

The saved figure carries its presentation, compatible params, selection and
camera poses. Patches keep only compatible values/references; a new question
clears the previous exercise's state. Retrieve the latest spec and live state
before editing across conversations. Do not rely on memory inside an iframe.

A sandbox reads its saved camera from `ctx.camera`, reports settled changes with
`ctx.setCamera({position, target})`, and handles `ctx.onCamera` for restoration.
Its local selected ids arrive in `ctx.selection` and `ctx.onSelection`; `ctx.select`
reports local ids to the shell, which namespaces them by primitive id. Use
`ctx.onFocus` for agent focus requests. Preserve ids across representations and
restore selection without fabricating a new user action.

Inspect start, intermediate poses, final state, interruption, reverse direction,
direct reopen and narrow layout. Check labels against the projected geometry,
including after orbit and resize. Test state/param agreement and absence of
unwanted teaching controls. Follow the inspection and language procedures;
schema validity and a smooth animation alone do not establish clarity.
