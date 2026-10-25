# Author a figure

Use when assembling or editing a scene. Choose what must become visible with figures; use design and inspection for visual quality. This is the assembly route, not a catalog to read before every answer.

Keep primitive identifiers short machine keys: lowercase ASCII with digits, `_` or
`-`, starting with a letter and at most 31 characters. Put localized prose in
labels and captions. Fix the exact schema path reported by a tool before retrying.

## Choose the API by the relation

If the representation is unclear, read aporia_guide scenes once for the overview. Otherwise go directly to the representation already chosen:

- scenes.plot (canonical scenes.graph): numerical coordinates, axes, curves and quantities changing together.
- scenes.network (canonical scenes.structure): nodes, references, causes, arguments and dependencies. The primitive graph-nodes belongs here, not to the coordinate-plot guide.
- Other representations follow the same scenes.<id> route.

Read primitive.<type> for the exact fields and nested data of the primitives actually used. Reuse a guide already in context at the same revision. An API example demonstrates syntax; choose the drawing from the explanatory relation rather than copying the example's layout.

## Assemble and check

A native spec has a primitives array; each primitive has a stable id, its supported type and that type's required properties. Read those properties from the chosen guide rather than inventing fields. Add params and bindings only for quantities the person can meaningfully manipulate. Separate independent views with layout.regions; otherwise primitives share the same canvas. The chosen representation guide supplies complete accepted examples and its frame requirements.

For an existing figure, recover its saved source with aporia_project when needed, then update it with aporia_update. Keep meaningful identities and data across the change, while allowing a different primitive or layout when the new question needs it. aporia_show opens a new card. Do not claim an update from a code block or a highlight that cannot expose the relation.

Inspect the exact draft and the meaningful narrow/theme/control states before showing it. Native SVG uses aporia_preview; WebGL and sandbox need a real host/browser. Preview saves nothing and opens no card. Apply repairs to the same draft, then publish with show or update. No controls is valid for a static explanation.

A question/reveal is only for an agreed prediction: ask in chat, record the actual words and figure, then reveal with update. Never invent an attempt to unlock a figure or withhold a requested answer.

## Load advanced details when needed

- [authoring-reference](authoring-reference.md), also aporia_guide authoring-reference: detailed scene assembly, bindings, provenance, withholding, progressive edits and source reuse.
- composition: linked views and composition patterns.
- motion: authored presentation states, transitions and 2D/3D continuity.

Keep long explanations in chat. Figure labels and controls follow the person's language; copied code identifiers and literal quotes remain unchanged.
