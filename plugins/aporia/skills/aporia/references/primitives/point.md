# Primitive point
Used in scenes.graph (Coordinate plot): A quantity that changes with another.
Used in scenes.geometry (Geometry): Shapes, coordinates, mathematical arrays and geometric measures.
Used in scenes.simulation (Simulation): A process that unfolds over time; with `play` it visibly advances.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "Point {label} at {at}",
    "verifiedWith": []
  },
  "bindable": [
    "at"
  ],
  "degradesTo": null,
  "derived": {},
  "description": "A labelled point; draggable only if bound to the single control.",
  "example": {
    "at": {
      "x": 1,
      "y": 1
    },
    "id": "p",
    "label": "P",
    "on": "ax",
    "type": "point"
  },
  "factual": [],
  "family": "mark",
  "frame": "axes|number-line|grid",
  "frames": [
    "axes",
    "grid",
    "number-line"
  ],
  "props": {
    "anchor": {
      "default": "auto",
      "description": "side of the point for the label; auto moves it off the lines of the figure",
      "enum": [
        "auto",
        "n",
        "ne",
        "e",
        "se",
        "s",
        "sw",
        "w",
        "nw"
      ],
      "type": "string"
    },
    "at": {
      "additionalProperties": {
        "type": [
          "number",
          "string"
        ]
      },
      "type": "object"
    },
    "label": {
      "description": "{x} and {y} print the coordinates in the axis number format",
      "type": "string"
    },
    "offset": {
      "description": "extra pixel nudge of the label",
      "properties": {
        "dx": {
          "type": "number"
        },
        "dy": {
          "type": "number"
        }
      },
      "type": "object"
    },
    "on": {
      "type": "string"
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
    "continuous",
    "spatial"
  ],
  "type": "point",
  "version": 1
}
```
