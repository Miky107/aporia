# Primitive grid
Used in scenes.geometry (Geometry): Shapes, coordinates, mathematical arrays and geometric measures.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "Grid of {rows} by {cols}",
    "verifiedWith": []
  },
  "bindable": [
    "rows",
    "cols",
    "cellFill"
  ],
  "degradesTo": null,
  "derived": {},
  "description": "Discrete lattice frame (cells, pixels, matrices as positions).",
  "example": {
    "cols": 8,
    "id": "g",
    "rows": 8,
    "type": "grid"
  },
  "factual": [],
  "family": "frame",
  "frame": "self",
  "frames": [
    "self"
  ],
  "props": {
    "cellFill": {
      "description": "Expression over (i, j); cells where it is nonzero are filled in tone, their label in the surface colour. Lights cells without axes, e.g. \"i == $r && j == $c\"",
      "type": "string"
    },
    "cellLabel": {
      "description": "Numeric expression over zero-based i (row) and j (column), e.g. i == j ? 2 : 0. Returns a number, not a quoted string. No row/col/x/y aliases.",
      "type": "string"
    },
    "cols": {
      "description": "1 to 64, or an expression over the params (rounded)",
      "maximum": 64,
      "minimum": 1,
      "type": [
        "integer",
        "string"
      ]
    },
    "origin": {
      "default": "top",
      "description": "bottom counts row i from the bottom (y up); highlight cells and matrix-heat follow",
      "enum": [
        "top",
        "bottom"
      ],
      "type": "string"
    },
    "rows": {
      "description": "1 to 64, or an expression over the params (rounded)",
      "maximum": 64,
      "minimum": 1,
      "type": [
        "integer",
        "string"
      ]
    },
    "tickStart": {
      "default": 0,
      "description": "first index the ticks print",
      "enum": [
        0,
        1
      ],
      "type": "integer"
    },
    "ticks": {
      "default": false,
      "description": "print column indices under the grid and row indices on its left",
      "type": "boolean"
    },
    "tone": {
      "default": "accent",
      "description": "fill of the cells cellFill lights",
      "enum": [
        "accent",
        "tension",
        "muted",
        "ink"
      ],
      "type": "string"
    },
    "xTitle": {
      "description": "title under the grid",
      "maxLength": 40,
      "type": "string"
    },
    "yTitle": {
      "description": "title turned up on the left of the grid",
      "maxLength": 40,
      "type": "string"
    }
  },
  "renderer": "svg",
  "status": "experimental",
  "tags": [
    "spatial",
    "discrete"
  ],
  "type": "grid",
  "version": 1
}
```
