# Primitive prediction-overlay
Used in scenes.graph (Coordinate plot): A quantity that changes with another.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "Your prediction {value} against {compareTo}: {derived.differs ? 'differs' : 'matches'}, difference {derived.delta}",
    "verifiedWith": []
  },
  "bindable": [
    "value",
    "polyline"
  ],
  "degradesTo": "highlight",
  "derived": {
    "delta": "signed difference",
    "differs": "prediction vs truth beyond tolerance"
  },
  "description": "The reader's prediction as a grey dashed ghost against the truth; after the reveal a coral verdict says 'differs' (ADR-029 §9). Drawn after every other primitive.",
  "example": {
    "compareTo": "r.value",
    "id": "po",
    "kind": "value",
    "on": "ax",
    "type": "prediction-overlay",
    "value": 2.5
  },
  "factual": [],
  "family": "annotation",
  "frame": "axes|number-line|table",
  "frames": [
    "axes",
    "number-line",
    "table"
  ],
  "props": {
    "axis": {
      "description": "axis a value prediction marks: x draws a vertical line; default x on a number line, y on axes",
      "enum": [
        "x",
        "y"
      ],
      "type": "string"
    },
    "compareTo": {
      "description": "primitive id or derived ref",
      "type": "string"
    },
    "kind": {
      "enum": [
        "direction",
        "value",
        "order",
        "shape"
      ],
      "type": "string"
    },
    "on": {
      "type": "string"
    },
    "polyline": {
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
    "value": {}
  },
  "renderer": "svg",
  "status": "experimental",
  "tags": [
    "annotation"
  ],
  "type": "prediction-overlay",
  "version": 1
}
```
