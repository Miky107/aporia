# Primitive curve
Used in scenes.graph (Coordinate plot): A quantity that changes with another.
Used in scenes.simulation (Simulation): A process that unfolds over time; with `play` it visibly advances.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "Curve {of}, {trend} from {domain[0]} to {domain[1]}, maximum {derived.max}",
    "verifiedWith": []
  },
  "bindable": [
    "of",
    "domain"
  ],
  "degradesTo": null,
  "derived": {
    "max": "max of f on domain",
    "min": "min of f on domain",
    "zeros": "roots on domain"
  },
  "description": "Graph of an expression or of the scene model over the frame domain.",
  "example": {
    "id": "f",
    "of": "model",
    "on": "ax",
    "type": "curve"
  },
  "factual": [],
  "family": "mark",
  "frame": "axes",
  "frames": [
    "axes"
  ],
  "props": {
    "dashed": {
      "default": false,
      "type": "boolean"
    },
    "domain": {
      "description": "[from, to]; each end a number or an expression of the params (\"$x0 - 3*$w\")",
      "items": {
        "oneOf": [
          {
            "type": "number"
          },
          {
            "maxLength": 400,
            "minLength": 1,
            "type": "string"
          }
        ]
      },
      "maxItems": 2,
      "minItems": 2,
      "type": "array"
    },
    "label": {
      "description": "short name drawn beside the visible end of the curve; give one to every curve when a plot has several",
      "maxLength": 40,
      "type": "string"
    },
    "of": {
      "description": "'model' or an expression in x",
      "type": "string"
    },
    "on": {
      "type": "string"
    },
    "samples": {
      "default": 200,
      "maximum": 2000,
      "type": "integer"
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
    }
  },
  "renderer": "svg",
  "status": "experimental",
  "tags": [
    "continuous"
  ],
  "type": "curve",
  "version": 1
}
```
