# Primitive label-readout
Used in scenes.graph (Coordinate plot): A quantity that changes with another.
Used in scenes.geometry (Geometry): Shapes, coordinates, mathematical arrays and geometric measures.
Used in scenes.simulation (Simulation): A process that unfolds over time; with `play` it visibly advances.
Used in scenes.structure (Relationship diagram): Relations, causes, arguments or dependencies.
Used in scenes.program (Code and program state): A program's execution, analysis or transformation that must be followed.
Used in scenes.table (Table): A dataset or alternatives whose rows and columns are the actual object of comparison.
Used in scenes.space (3D): An object in space: a molecule, a part, a structure.
Used in scenes.device (Authored SVG and assembled objects): A custom 2D composition of mathematical objects, diagrams, source material or articulated physical parts.
Used in scenes.timeline (Timeline): Facts or steps that matter by their order.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "{label}: {value} {unit}",
    "verifiedWith": []
  },
  "bindable": [
    "value"
  ],
  "degradesTo": null,
  "derived": {},
  "description": "Monospace value in a frame corner, `label = value` for a symbol and `label: value` for a word (or a `format` template), number by locale or text by condition; ≤ 5 per scene. A bare value no control moves, or one that only repeats a control's param, is dropped unless it has a unit, format or chip.",
  "example": {
    "corner": "top-right",
    "id": "sum",
    "label": "sum",
    "type": "label-readout",
    "value": "r.value"
  },
  "factual": [
    "label",
    "value"
  ],
  "family": "annotation",
  "frame": "any",
  "frames": [
    "any"
  ],
  "props": {
    "chip": {
      "description": "draw the readout as a compact chip in its corner and list it to the host (e.g. 'flexion ≈ 30°')",
      "type": "boolean"
    },
    "corner": {
      "default": "bottom-right",
      "enum": [
        "top-left",
        "top-right",
        "bottom-left",
        "bottom-right"
      ],
      "type": "string"
    },
    "format": {
      "description": "line template with {label}, {value} and {unit}, e.g. 'scene {value} of 6'",
      "maxLength": 60,
      "type": "string"
    },
    "label": {
      "type": "string"
    },
    "precision": {
      "default": 2,
      "description": "decimals of a non-integer value, kept fixed while the value moves",
      "type": "integer"
    },
    "tone": {
      "default": "ink",
      "description": "colour of the value; with toneWhen it follows the value, e.g. tension once $load passes a limit",
      "enum": [
        "ink",
        "accent",
        "tension",
        "muted"
      ],
      "type": "string"
    },
    "unit": {
      "description": "printed after the value; '/10', '%' and '°' attach without a space",
      "type": "string"
    },
    "value": {
      "description": "expression in x and $params, e.g. riemann_left($n); a text expression, e.g. \"$v > 25 ? 'slack' : 'taut'\"; or derived ref <primitiveId>.<derived>, e.g. riemann.value",
      "type": "string"
    }
  },
  "renderer": "svg",
  "status": "experimental",
  "tags": [
    "annotation"
  ],
  "type": "label-readout",
  "version": 1
}
```
