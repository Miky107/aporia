# Primitive area
Used in scenes.graph (Coordinate plot): A quantity that changes with another.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "Area under {under} between {interval[0]} and {interval[1]} with {n} rectangles, value {derived.value}",
    "verifiedWith": []
  },
  "bindable": [
    "n",
    "interval",
    "method"
  ],
  "degradesTo": "curve",
  "derived": {
    "error": "value - exact",
    "value": "area by method"
  },
  "description": "Region under a curve or between two curves, exact or approximated by n slices.",
  "example": {
    "id": "r",
    "method": "left",
    "n": "$n",
    "on": "ax",
    "type": "area",
    "under": "f"
  },
  "factual": [],
  "family": "mark",
  "frame": "axes",
  "frames": [
    "axes"
  ],
  "props": {
    "above": {
      "description": "optional second curve id",
      "type": "string"
    },
    "interval": {
      "description": "endpoints, numbers or $param",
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
    "method": {
      "default": "exact",
      "enum": [
        "exact",
        "left",
        "right",
        "mid",
        "trapezoid"
      ],
      "type": "string"
    },
    "n": {
      "description": "count or $param",
      "type": [
        "integer",
        "string"
      ]
    },
    "on": {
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
    "under": {
      "description": "curve id",
      "type": "string"
    }
  },
  "renderer": "svg",
  "status": "experimental",
  "tags": [
    "continuous"
  ],
  "type": "area",
  "version": 1
}
```
