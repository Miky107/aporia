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
Check coordinate conventions, relative orientations and attachments against
the claimed relationship. Inspect it from more than one angle; a camera move
cannot repair geometry that encodes the wrong relationship.

## Native spatial compositions

A stage `space3d` node embeds the existing `space3d` scene definition in `scene`.
Give each spatial region its own viewport with `mode: "3d"`, `projection:
"perspective" | "orthographic"` and a localized label. Use an explicit `camera:
{position, target, quaternion?, distance?, fov?}` when the explanation depends on
a reproducible orientation. Internal object ids are shared with other marks.
In a native composition, put position, target and field of view on
`viewports[].camera`. `scene.camera` supports only the `orbit` interaction flag;
framing fields there are refused rather than silently ignored. Existing
standalone `space3d` primitives keep their original camera contract.
Give pickable objects localized labels. They can be selected with keyboard
buttons as well as the pointer; selection does not move the camera. Setting
`orbit: false` disables both pointer and keyboard camera gestures.

A native state may set `stageCameras["<stage>.<view>"]` to absolute
`{position, target, quaternion?, distance?}`. Tracks address
`<stage>._camera.<view>`. Object tracks address `<stage>.<space>.<object>` with
`position`, `scale`, `rotation` (Euler radians), `quaternion`, `opacity` and
`visible` and `role`. A role follows the stage palette in both 2D and 3D.
Use `position: [x, y, z]` for a spatial piece; 2D `x`/`y` tracks do not
translate that piece and are refused. Object ids must remain unique across
the spatial hierarchy. Group children use the same strict object contract;
lines and point clouds use `path`, not an invented `points` field. `from` and
`to` are arrow endpoints; they do not construct a line. Check the documented
geometry fields for the chosen shape and inspect the actual rendered geometry.
Native canvases clip to their rectangular viewport. SVG `clip` and `mask`
on that panel or its ancestors are refused; use a framed spatial view or
an explicit SVG representation when the explanation needs a shaped mask.
A spatial group passes its role to children unless they declare their own;
`role: ""` restores inherited or intrinsic material colors. Named roles change
categorically. Use explicit hex endpoints for a smooth color interpolation.
Colors and opacity reuse the existing mesh, buffers and materials; selection
remains a separate emphasis. World-space text sprites preserve their glyph mask
while changing color, opacity or theme. Fully transparent paint is excluded
from picking and keyboard access; linked annotations follow its paint alpha. A group callout
uses the largest visible descendant alpha, so it remains attached when any
child is still painted. Quaternion motion follows the shortest arc; it does not infer a
pedagogical relationship. Keep camera distance and 2D zoom strictly positive.
Distance and zoom tracks use positive scalar interpolation, including when an
easing anticipates or overshoots. For a camera orbit, declare quaternion and
distance together; a straight position path through its own target is invalid.

Use `scene.objects[].shape: "surface"` with `z` for a height field, or `r:
["x(u,v)", "y(u,v)", "z(u,v)"]`, `uRange`, `vRange` and `resolution` for a full
Cartesian parameterization. Do not supply both `z` and `r`. Sampling and cumulative
geometry are bounded before later objects are allocated. A composition supports
up to four spatial views within the shared 50,000-vertex budget.

A screen annotation uses `project: {space, object?, point?, anchor?, margin?, offset?}`. Its position
is computed through the actual camera after camera, object and size changes.
Keep annotation offsets small and inspect occlusion. A hidden spatial parent
also hides its projected marks. Ordinary 2D text and notation attached to axes
keep pixel-sized typography; use `units: "world"` explicitly if the glyphs
must transform with the coordinate geometry.

In a program, include the `stage3d` library alongside `stage` and `math` when
needed. `ctx.stage.mount` uses the same composition kernel. Its handle exposes
`project(space, object?, point?, anchor?)`, `frame(view, objectIds?, padding?)`,
`restoreCamera(view, pose)` and `resetView()`. Framing returns a pose computed from
real transformed geometry. Selection, focus and camera movement remain separate.
For spatial object paths, use `followPath(target, points, duration, "position")`;
the default helper addresses the scalar `x` and `y` properties of 2D marks.

A 2D viewport may declare `fit: {objects: ["shape", "equation.term"], margin: 24}`.
It follows current transformed bounds, including reader changes. An explicit
presentation or restored reader camera takes precedence. Use separate views
when labels need pixel-sized typography. `handle.frame` also supports 2D view
ids and explicit part identities; its optional third argument is a pixel margin
for 2D and a multiplicative padding for 3D. Restore the returned pose with
`restoreCamera`. Do not frame an entire lesson when only one relationship is
currently being discussed.

Native `space3d` nodes support `manipulate: [{object, axis: "x" | "y" | "z",
param, label, min?, max?, step?}]`. The named object's `position[axis]` must
reference that exact model parameter; use a parent group for model scaling or
rotation. Enable `scene.pick`. One axis per piece keeps the gesture unambiguous.
A ray is mapped onto that transformed model axis. An axis viewed end-on cannot
be dragged reliably; use the precise quantity control or keyboard fallback.
Tab reaches each localized piece name; arrow keys change its parameter. Piece
input yields its position track while preserving unrelated appearance. It never
records learning evidence or advances the explanation.

Framing excludes hidden/transparent descendants of a group. It reserves the full
known bounds of a contour under construction (`draw`/`trim`), so drawing does not
make the camera breathe. Declare visibility separately to remove an object from
the framing. A drag begun during visual displacement keeps the displayed offset
and untouched components until the next presentation; it applies only the gesture
delta to the bounded model quantity. Reader controls then update that same axis.

Projected annotations evaluate `project.point` expressions from the current model.
Their local `x`, `y`, scale, rotation and growth apply after projection, in screen
units. This permits a measured handoff or a small local offset without guessing
camera coordinates. Their visibility and accessible presence follow that same
actual projected point and the object's visible ancestors. A hidden piece must
not leave an orphan label behind.

For native stage objects, choose one orientation representation per object in a
choreography: `rotation` uses XYZ Euler radians; `quaternion` uses shortest-arc
orientation interpolation. Switching representations between states preserves the
current appearance. Do not write both simultaneously. Use explicit Euler turns
when full revolutions matter; equal quaternion endpoints describe equal poses.

Native stage camera `distance`, when given, sets the radius from its target along
the camera's orientation. It has the same placement semantics with an explicit
quaternion or an implicit look-at direction. Orthographic framing uses that radius
as its scale. Otherwise position and target determine the radius. Returning from
a quaternion state to a look-at state creates an orientation track with the same
final pose as direct reopening. Reader orbit starts from the displayed pose,
including its radius and roll, rather than the initial camera coordinates.

A native `space3d` node's `x`, `y`, scale, rotation, growth and parent-group
transforms position its panel in the viewport's pixel plane. Its intrinsic bounds
match that viewport. Scene-object `position`, `scale` and orientation still refer
to the three-dimensional world. The viewport clips the transformed panel; labels
whose source point leaves it also leave drawing and keyboard focus. Authored
annotation offsets can still place a visible source's label outside the panel.
Picking, piece dragging and camera dragging use the inverse panel transform,
including host scaling, so a transformed view keeps its direct manipulation.

Use `project.anchor: "top" | "bottom" | "left" | "right"` for a label outside a
changing object. The anchor follows its transformed geometric bounds through the
actual camera and panel; `margin` defaults to eight screen pixels. Measured label
ink, including scale and rotation, aligns outside that edge. Label `x`/`y` and
`project.offset` remain explicit screen offsets. `center` centers the annotation
on the projected bounds. The default `origin` preserves point-based projection.
Supply a geometric anchor or an explicit local `point`, never both. The same
optional anchor is the fourth argument of `ctx.stage.project`.

Bounds anchors clip conservative geometric bounds against the camera frustum
and viewport before projecting them. A partially visible object keeps an anchor;
empty or entirely out-of-view geometry has no fabricated anchor. Source visibility and visual alpha also apply to its
screen annotations. Inspect geometry, labels and occlusion after camera changes,
model manipulation and resize; a fixed offset from an object's origin does not
keep a callout outside a growing or magnified shape.

A gesture's `min`/`max` may crop a model range; the model's step grid remains
anchored at its original lower bound. A cropped range with no legal model stop
is rejected before showing it. Native gestures expose exact numeric input under
a collapsed precision disclosure, using the authored localized piece/mark name.
Declare an ordinary quantity interaction explicitly when a visible slider below
the figure will help the reader. An inferred UI step preserves the authored
initial value; declare the model step when discreteness has domain meaning.

Native reader camera state retains position, target, optional quaternion and
distance when reopened or carried into a compatible figure update. A legacy
position/target-only view remains valid and keeps its look-at orientation.
A program using `ctx.setCamera` may save the same complete pose; restore it
through the native stage handle when quaternion orientation matters.

Enable `scene.pick` only when selection helps the explanation. Within that frame,
`object.pick: false` excludes an object and its descendants from pointer selection
and keyboard selection controls. Decorative axes and guides need no interactive
names. A child cannot re-enable selection below an excluded group or disabled
frame. Manipulated pieces must remain selectable and have localized names.
