# Author continuity, not decoration

Use motion when it exposes a correspondence, construction, change of scale or
mechanism. Keep the same example, data, object identities and visual roles as its
representation changes. The conversation chooses the pedagogical state; a tap,
a drag or an animation finishing is not evidence of understanding.

## Agent-owned states

A scene may declare `presentation: {initial, states}`. `states` maps internal ids
to `{params?, focus?, cameras?}`. Call `aporia_update` with `presentation: "id"`
to apply a named state on the same figure. The default is a direct cut. Add `transition: "animate"` only when an authored correspondence explains the next state. The conversation triggers that choice; no timer, animation completion or reader click advances teaching. Unknown states are refused. A figure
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

## Compose reusable motion

`ctx.motion.compose(plan, {baseline, apply})` compiles a serializable plan and
returns a timeline with the existing normalized `seek(progress)` and `play`, plus
`pause`, `resume`, `reverse`, `finish`, `sample(milliseconds)`, `duration` and
`markers`. Sampling reconstructs a pose without replay or user-event recording.
The baseline and each applied frame map object ids to property/value maps.

Build plans with `sequence(...clips)`, `parallel(...clips)`,
`stagger(delayMilliseconds, ...clips)`, `wait(milliseconds)` and `marker(name)`.
`tween({target, property, from?, to, duration, easing?})` animates one property;
omitting `from` uses its baseline or preceding track's settled value. `keyframes`
accepts target, property, values and total duration. Helpers live on `ctx.motion`.
Parallel tracks may animate different properties of the same object. Overlapping
writers of the same property are rejected before playback. Durations are in
milliseconds, including stagger's start-to-start delay; plans are bounded to
60 seconds, 1024 clips and 12 nested composition levels.

Easing names are `linear`, `smooth`, `easeIn`, `easeOut`, `easeInOut`, `anticipate`,
`overshoot`, `thereAndBack` and `step`. Returning clips settle at their starting
value. `mix` permits geometric overshoot; the compatible `interpolate` remains
clamped. Rotation tracks may specify `interpolation: "quaternion"` with normalized
four-coordinate endpoints. No automatic timing advances the conversation.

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

Hidden representations must also leave the accessibility tree and keyboard order.
Opacity zero alone does not hide SVG text or controls from assistive technology.
Unmount inactive layers or use hidden/inert semantics as appropriate. Check the
actual canvas style: renderer libraries may set inline display styles. Keep only
the current manipulation available during a handoff; preserve useful focus when
redrawing selected marks.

Publish meaningful computed readouts through declared sandbox keys when the
model needs to discuss manipulation results. Report them when their mathematical
inputs change or a state settles, not on every animation frame. The widget saves
the rendered parameters and presentation alongside those readings. After a
conversation resumes, retrieve the project source: old readings are omitted when
their input snapshot no longer matches. Do not fill the gap with remembered or
invented results while the new figure has not reported its computation.

## Motion and performance budget

Do not crossfade two complete explanations on top of each other. Clear outgoing
labels first, move the shared objects, then introduce the incoming annotations.
A direct cut is better when motion adds no explanatory relationship. Use small
secondary action icons in the upper-right reserved corner; keep parameter controls
below and give icons localized names, tooltips and keyboard focus.

Compute the mathematical model when its inputs change. Precompute correspondence
and path sampling, reuse geometry/materials and update only moving attributes per
frame. Resize drawing buffers only when dimensions or pixel ratio change. Stop
custom loops offscreen and release resources on disposal. Do not rebuild a matrix,
parse code or rerun a simulation just to change its opacity. The motion owner
retains active timelines only; completed handles can be replayed until disposal.

## Aggregate preparation budgets

A motion plan is limited to 1,024 clips, 60 seconds and twelve composition levels.
Before copying endpoints or baselines, compilation also checks their combined
payload: at most 512,000 value items and 4 MiB of numeric/text data. UTF-8 text
counts by bytes. Baselines also allow at most 4,096 targets and 64 properties
per target; identities have at most 200 characters and count toward the payload.
Nested arrays do not get independent copies of this allowance.
Keep densely sampled geometry in the scene model and animate compact trackers
when possible. Every property writer still needs a coherent correspondence.

Path parsing stops at 50,000 sampled points across all subpaths; correspondence
sampling shares that ceiling across both endpoints. Scene resolution stops as
soon as its cumulative point budget is exhausted. Immutable path strings and
lengths are reused during opacity and camera changes. Mutable programmatic path
data remains live; freezing only its outer array does not make it immutable.
These caches live in memory and do not create new persistent user data.

Open-figure replacements prepare in an inert offscreen container. The previous
figure remains usable until the candidate is drawable. The widget preserves
compatible reader quantities, selection, camera and keyboard focus at publication,
using the current dimensions. Preparation is cancelled when superseded or after
30 seconds; a late resource cannot replace the latest figure. This bounds resource
loading, not the conversation or a teaching turn. If an update fails, inspect its
reported cause, repair the definition or resource and request the update again.

Native 3D model updates retain compatible meshes, materials and GPU buffer
identities. Changed samples update their arrays; unchanged transform and opacity
frames do not regenerate geometry. A topology or shared-resource correspondence
change replaces the affected content. Prefer a stable sampling grid for continuous
quantities, and declare representation changes as a choreography instead of
relying on incidental vertex indices to imply semantic equivalence.
