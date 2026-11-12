# Primitive shape
Used in scenes.geometry (Geometry): Shapes, coordinates, mathematical arrays and geometric measures.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "{kind} with area {derived.area}",
    "verifiedWith": []
  },
  "bindable": [
    "center",
    "radius",
    "points"
  ],
  "degradesTo": null,
  "derived": {
    "area": "pi r^2 for a circle, shoelace area for a polygon (0 below 3 points)"
  },
  "description": "Circle or polygon in model coordinates, outlined or faintly filled, optionally labeled, with its area derived.",
  "example": {
    "center": [
      0,
      0
    ],
    "id": "c",
    "kind": "circle",
    "on": "ax",
    "radius": "$r",
    "type": "shape"
  },
  "factual": [],
  "family": "mark",
  "frame": "axes",
  "frames": [
    "axes"
  ],
  "props": {
    "center": {
      "description": "[x, y] in model units, numbers or $param",
      "items": {
        "type": [
          "number",
          "string"
        ]
      },
      "maxItems": 2,
      "minItems": 2,
      "type": "array"
    },
    "fill": {
      "default": false,
      "description": "a faint wash marking a region; a shape covering most of the plot is drawn outlined",
      "type": "boolean"
    },
    "kind": {
      "default": "circle",
      "enum": [
        "circle",
        "polygon"
      ],
      "type": "string"
    },
    "label": {
      "description": "name of the region, drawn at its centre (e.g. a section of a device)",
      "maxLength": 24,
      "type": "string"
    },
    "on": {
      "type": "string"
    },
    "points": {
      "description": "polygon vertices as [x, y] pairs in model units, numbers or expressions of $params (a vertex that reads one param can be dragged)",
      "items": {
        "items": {
          "type": [
            "number",
            "string"
          ]
        },
        "maxItems": 2,
        "minItems": 2,
        "type": "array"
      },
      "maxItems": 64,
      "minItems": 3,
      "type": "array"
    },
    "radius": {
      "description": "circle radius, number > 0 or $param",
      "exclusiveMinimum": 0,
      "type": [
        "number",
        "string"
      ]
    },
    "tone": {
      "default": "accent",
      "enum": [
        "accent",
        "tension",
        "muted"
      ],
      "type": "string"
    }
  },
  "renderer": "svg",
  "status": "experimental",
  "tags": [
    "spatial",
    "continuous"
  ],
  "type": "shape",
  "version": 1
}
```
