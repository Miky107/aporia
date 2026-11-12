# Primitive sketch-layer
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "{strokes.length} strokes by the reader",
    "verifiedWith": []
  },
  "bindable": [],
  "degradesTo": null,
  "derived": {
    "bbox": "bounding box of strokes"
  },
  "description": "Reader strokes as normalized polylines in model coordinates; input, not output.",
  "example": {
    "id": "sk",
    "on": "ax",
    "strokes": [],
    "type": "sketch-layer"
  },
  "factual": [],
  "family": "annotation",
  "frame": "any",
  "frames": [
    "any"
  ],
  "props": {
    "on": {
      "type": "string"
    },
    "strokes": {
      "items": {
        "items": {
          "items": {
            "type": "number"
          },
          "maxItems": 2,
          "minItems": 2,
          "type": "array"
        },
        "type": "array"
      },
      "type": "array"
    },
    "tone": {
      "default": "tension",
      "type": "string"
    }
  },
  "renderer": "svg",
  "status": "experimental",
  "tags": [
    "annotation",
    "spatial"
  ],
  "type": "sketch-layer",
  "version": 1
}
```
