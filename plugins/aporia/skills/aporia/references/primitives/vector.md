# Primitive vector
Used in scenes.geometry (Geometry): Shapes, coordinates, mathematical arrays and geometric measures.
Used in scenes.simulation (Simulation): A process that unfolds over time; with `play` it visibly advances.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "Vector {label} with magnitude {derived.norm} and angle {derived.angle}",
    "verifiedWith": []
  },
  "bindable": [
    "origin",
    "components"
  ],
  "degradesTo": "segment",
  "derived": {
    "angle": "angle from x axis",
    "norm": "norm(components)"
  },
  "description": "Vector with origin and components; the only arrow allowed in the catalog, because it denotes a quantity.",
  "example": {
    "components": {
      "x": "$vx",
      "y": 2
    },
    "id": "v",
    "on": "ax",
    "origin": {
      "x": 0,
      "y": 0
    },
    "type": "vector"
  },
  "factual": [],
  "family": "mark",
  "frame": "axes|number-line",
  "frames": [
    "axes",
    "number-line"
  ],
  "props": {
    "components": {
      "type": "object"
    },
    "label": {
      "type": "string"
    },
    "on": {
      "type": "string"
    },
    "origin": {
      "type": "object"
    },
    "tone": {
      "default": "accent",
      "enum": [
        "ink",
        "accent",
        "tension"
      ],
      "type": "string"
    }
  },
  "renderer": "svg",
  "status": "experimental",
  "tags": [
    "continuous",
    "spatial"
  ],
  "type": "vector",
  "version": 1
}
```
