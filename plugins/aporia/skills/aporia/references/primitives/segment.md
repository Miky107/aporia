# Primitive segment
Used in scenes.graph (Coordinate plot): A quantity that changes with another.
Used in scenes.geometry (Geometry): Shapes, coordinates, mathematical arrays and geometric measures.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "Segment from {from} to {to}, slope {derived.slope}",
    "verifiedWith": []
  },
  "bindable": [
    "from",
    "to"
  ],
  "degradesTo": null,
  "derived": {
    "length": "euclidean length",
    "slope": "(to.y-from.y)/(to.x-from.x)"
  },
  "description": "Straight segment between two model points; tangent, secant, chord.",
  "example": {
    "from": {
      "x": 0,
      "y": 0
    },
    "id": "s",
    "on": "ax",
    "to": {
      "x": 1,
      "y": 1
    },
    "type": "segment"
  },
  "factual": [],
  "family": "mark",
  "frame": "axes|number-line",
  "frames": [
    "axes",
    "number-line"
  ],
  "props": {
    "dashed": {
      "default": false,
      "type": "boolean"
    },
    "from": {
      "type": "object"
    },
    "label": {
      "description": "short text beside the midpoint; {length} and {slope} print the derived values",
      "maxLength": 60,
      "type": "string"
    },
    "on": {
      "type": "string"
    },
    "opacity": {
      "default": 1,
      "maximum": 1,
      "minimum": 0.1,
      "type": "number"
    },
    "to": {
      "type": "object"
    },
    "tone": {
      "default": "ink",
      "enum": [
        "ink",
        "accent",
        "tension",
        "muted"
      ],
      "type": "string"
    },
    "width": {
      "default": 1.5,
      "maximum": 6,
      "minimum": 0.5,
      "type": "number"
    }
  },
  "renderer": "svg",
  "status": "experimental",
  "tags": [
    "continuous",
    "spatial"
  ],
  "type": "segment",
  "version": 1
}
```
