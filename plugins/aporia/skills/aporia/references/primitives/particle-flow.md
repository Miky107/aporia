# Primitive particle-flow
Used in scenes.simulation (Simulation): A process that unfolds over time; with `play` it visibly advances.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "{derived.count} particles in a {field} field, {motion}",
    "verifiedWith": []
  },
  "bindable": [
    "count",
    "strength"
  ],
  "degradesTo": null,
  "derived": {
    "count": "number of particles drawn"
  },
  "description": "Seeded particles advected by a vector field over the plot; under reduced motion they stay static at their seeded positions.",
  "example": {
    "count": 200,
    "field": "rotation",
    "id": "pf",
    "on": "ax",
    "seed": 1,
    "type": "particle-flow"
  },
  "factual": [],
  "family": "mark",
  "frame": "axes",
  "frames": [
    "axes"
  ],
  "props": {
    "count": {
      "default": 200,
      "description": "particle count, 1 to 2000, or $param",
      "maximum": 2000,
      "minimum": 1,
      "type": [
        "integer",
        "string"
      ]
    },
    "field": {
      "default": "rotation",
      "description": "rotation: vx = -strength*y, vy = strength*x; uniform: vx = strength, vy = 0",
      "enum": [
        "rotation",
        "uniform"
      ],
      "type": "string"
    },
    "on": {
      "type": "string"
    },
    "seed": {
      "default": 1,
      "description": "PRNG seed for the initial positions",
      "maximum": 4294967295,
      "minimum": 0,
      "type": "integer"
    },
    "strength": {
      "default": 1,
      "description": "field strength, or $param",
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
    "continuous",
    "spatial"
  ],
  "type": "particle-flow",
  "version": 1
}
```
