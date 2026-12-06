# Author a figure

Use when assembling or editing a scene. For a native 2D figure this page, the chosen scenes.<representation> and a primitive.<type> page for each primitive you use are enough: read them in one aporia_guide call with `topics`. Read design and inspection in full for 3D, a sandbox, motion, linked views, a progressive figure, or a preview defect you cannot place. This is the assembly route, not a catalog to read before every answer.

## What every figure must pass

- Name the inference first, in one private sentence: what object changes, what drives it, what the person should notice. If an ordinary chat table would carry the same inference, do not draw.
- One subject in the main area, secondary readings beside it; nothing decorative. Direct labels near their objects, long prose in chat: use the primitive's own `label` (a curve, a segment and a point each take one), or `callouts` when it has none, and mark the point a question is about.
- Four multimedia principles (Mayer) hold for every figure:
  - Segmenting: one step of the mechanism per view or stage; reveal the next with `stage` or a control, not all at once.
  - Spatial contiguity: each label, value and caption sits next to the mark it names; no legend or key the eye must travel to.
  - Coherence: drop every mark, word and decoration the inference does not need, including background grids and repeated prose.
  - Signalling: emphasise only the relation the current question is about (color, weight, an arrow or a callout), and fade the rest.
- Stable colors for stable roles, never color alone; emphasis only on the relation under discussion. Abstract figures stay flat and precise: arrays read as arrays, not rounded buttons.
- At most one meaningful control, below the drawing, changing the marks and the readings from the same model. No control is valid.
- Readable at 320 px and on desktop, in light and dark; nothing clips or overlaps.
- Labels, controls and accessible names in the person's language.
- With an open prediction, no label, color, tooltip or control discloses the answer.
- Preview with `spec` alone (`scene` is for a saved scene id). Look at the aporia_preview pixels, not its description: point to the marks that answer the request, then check the list above. Repair the cause and preview again.
- Pass `review` on show or update: `{draftHash, inference: string, evidence: string[], limitations?: string}`, listing only what you actually checked.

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

For an existing figure, recover its saved source with aporia_project when needed, then change its drawing with aporia_show figure and patch (a new card), or reveal, step or highlight it with aporia_update. Keep meaningful identities and data across the change, while allowing a different primitive or layout when the new question needs it. aporia_show opens a new card; the newest card of a figure is live. Do not claim an update from a code block or a highlight that cannot expose the relation.

Inspect the exact draft and the meaningful narrow/theme/control states before showing it. Native SVG uses aporia_preview; WebGL and sandbox need a real host/browser. Preview saves nothing and opens no card. Apply repairs to the same draft, then publish with aporia_show (or aporia_update for a reveal, step or highlight). No controls is valid for a static explanation.

A question/reveal is only for an agreed prediction: ask in chat, record the actual words and figure, then reveal with update. Never invent an attempt to unlock a figure or withhold a requested answer.

## Load advanced details when needed

- [authoring-reference](authoring-reference.md), also aporia_guide authoring-reference: detailed scene assembly, bindings, provenance, withholding, progressive edits and source reuse.
- composition: linked views and composition patterns.
- motion: authored presentation states, transitions and 2D/3D continuity.

Keep long explanations in chat. Figure labels and controls follow the person's language; copied code identifiers and literal quotes remain unchanged.
