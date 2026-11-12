# Primitive bar
Used in scenes.graph (Coordinate plot): A quantity that changes with another.
Used in scenes.table (Table): A dataset or alternatives whose rows and columns are the actual object of comparison.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "{data.length} bars, the largest {max.x} with {max.y}",
    "verifiedWith": []
  },
  "bindable": [
    "data"
  ],
  "degradesTo": "table",
  "derived": {
    "total": "sum of y"
  },
  "description": "Categorical or binned bars; the category names replace the numeric ticks of their axis.",
  "example": {
    "data": "counts",
    "id": "b",
    "on": "ax",
    "type": "bar",
    "x": "label",
    "y": "n"
  },
  "factual": [],
  "family": "mark",
  "frame": "axes",
  "frames": [
    "axes"
  ],
  "props": {
    "data": {
      "description": "a model.data key, or inline rows; a row may set its own `tone`, or `toneWhen: {when, then, else?}` evaluated every frame",
      "items": {
        "additionalProperties": true,
        "type": "object"
      },
      "maxItems": 60,
      "type": [
        "string",
        "array"
      ]
    },
    "on": {
      "type": "string"
    },
    "orient": {
      "default": "vertical",
      "description": "horizontal: names on the left, bars grow along x",
      "enum": [
        "vertical",
        "horizontal"
      ],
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
    },
    "values": {
      "default": false,
      "description": "print each value at the end of its bar, signed when the bars cross zero",
      "type": "boolean"
    },
    "x": {
      "description": "row key of the category name",
      "type": "string"
    },
    "y": {
      "description": "row key of the value: a number, an expression over $params or a derived ref",
      "type": "string"
    }
  },
  "renderer": "svg",
  "status": "experimental",
  "tags": [
    "continuous",
    "discrete",
    "tabular"
  ],
  "type": "bar",
  "version": 1
}
```
