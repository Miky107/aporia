# Primitive number-line
Used in scenes.geometry (Geometry): Shapes, coordinates, mathematical arrays and geometric measures.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "Number line from {range[0]} to {range[1]}",
    "verifiedWith": []
  },
  "bindable": [
    "range"
  ],
  "degradesTo": null,
  "derived": {},
  "description": "One-dimensional frame for points, intervals and vectors on a line.",
  "example": {
    "id": "nl",
    "range": [
      -5,
      5
    ],
    "type": "number-line"
  },
  "factual": [],
  "family": "frame",
  "frame": "self",
  "frames": [
    "self"
  ],
  "props": {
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
    "ticks": {
      "type": "number"
    },
    "unit": {
      "type": "string"
    }
  },
  "renderer": "svg",
  "status": "experimental",
  "tags": [
    "continuous",
    "discrete"
  ],
  "type": "number-line",
  "version": 1
}
```
