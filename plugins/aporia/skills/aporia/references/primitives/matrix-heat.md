# Primitive matrix-heat
Used in scenes.table (Table): A dataset or alternatives whose rows and columns are the actual object of comparison.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "Matrix of {rows} by {cols}, values from {derived.min} to {derived.max}",
    "verifiedWith": []
  },
  "bindable": [],
  "degradesTo": "table",
  "derived": {
    "max": "largest value (0 when empty)",
    "min": "smallest value (0 when empty)"
  },
  "description": "Matrix of numbers, each cell shaded by its value, drawn over a grid frame of the same size.",
  "example": {
    "id": "m",
    "on": "g",
    "type": "matrix-heat",
    "values": [
      [
        1,
        2,
        3
      ],
      [
        4,
        5,
        6
      ],
      [
        7,
        8,
        9
      ]
    ]
  },
  "factual": [],
  "family": "mark",
  "frame": "grid",
  "frames": [
    "grid"
  ],
  "props": {
    "on": {
      "description": "id of the grid frame; its rows and cols equal the matrix size",
      "type": "string"
    },
    "scale": {
      "default": "linear",
      "enum": [
        "linear"
      ],
      "type": "string"
    },
    "tone": {
      "default": "accent",
      "enum": [
        "accent",
        "tension",
        "muted"
      ],
      "type": "string"
    },
    "values": {
      "description": "rows of numbers with equal length; a cell may be an expression in $params, e.g. \"2 * $w\"",
      "items": {
        "items": {
          "type": [
            "number",
            "string"
          ]
        },
        "maxItems": 32,
        "type": "array"
      },
      "maxItems": 32,
      "type": "array"
    }
  },
  "renderer": "svg",
  "status": "experimental",
  "tags": [
    "tabular",
    "continuous"
  ],
  "type": "matrix-heat",
  "version": 1
}
```
