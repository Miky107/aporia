# Primitive axes
Used in scenes.graph (Coordinate plot): A quantity that changes with another.
Used in scenes.geometry (Geometry): Shapes, coordinates, mathematical arrays and geometric measures.
Used in scenes.simulation (Simulation): A process that unfolds over time; with `play` it visibly advances.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "Axes {x.label} from {x.range[0]} to {x.range[1]} and {y.label} from {y.range[0]} to {y.range[1]}",
    "verifiedWith": []
  },
  "bindable": [
    "x.range",
    "y.range"
  ],
  "degradesTo": null,
  "derived": {},
  "description": "2D Cartesian frame mapping model coordinates to the viewport; owns ticks, labels and units.",
  "example": {
    "id": "ax",
    "type": "axes",
    "x": {
      "label": "x",
      "range": [
        0,
        2
      ]
    },
    "y": {
      "label": "f(x)",
      "range": [
        0,
        4
      ]
    }
  },
  "factual": [],
  "family": "frame",
  "frame": "self",
  "frames": [
    "self"
  ],
  "props": {
    "aspect": {
      "default": "auto",
      "enum": [
        "auto",
        "equal"
      ],
      "type": "string"
    },
    "grid": {
      "default": false,
      "type": "boolean"
    },
    "x": {
      "properties": {
        "label": {
          "type": "string"
        },
        "range": {
          "items": {
            "type": "number"
          },
          "maxItems": 2,
          "minItems": 2,
          "type": "array"
        },
        "scale": {
          "default": "linear",
          "enum": [
            "linear",
            "log"
          ],
          "type": "string"
        },
        "ticks": {
          "description": "explicit tick values, e.g. 7, 13, 34, 70 on a log axis",
          "items": {
            "type": "number"
          },
          "maxItems": 12,
          "type": "array"
        },
        "unit": {
          "type": "string"
        }
      },
      "required": [
        "range"
      ],
      "type": "object"
    },
    "y": {
      "properties": {
        "label": {
          "type": "string"
        },
        "range": {
          "items": {
            "type": "number"
          },
          "maxItems": 2,
          "minItems": 2,
          "type": "array"
        },
        "scale": {
          "default": "linear",
          "enum": [
            "linear",
            "log"
          ],
          "type": "string"
        },
        "ticks": {
          "description": "explicit tick values, e.g. 7, 13, 34, 70 on a log axis",
          "items": {
            "type": "number"
          },
          "maxItems": 12,
          "type": "array"
        },
        "unit": {
          "type": "string"
        }
      },
      "required": [
        "range"
      ],
      "type": "object"
    }
  },
  "renderer": "svg",
  "status": "experimental",
  "tags": [
    "continuous",
    "spatial"
  ],
  "type": "axes",
  "version": 1
}
```
