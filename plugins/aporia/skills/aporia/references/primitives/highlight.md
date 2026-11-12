# Primitive highlight
Used in scenes.graph (Coordinate plot): A quantity that changes with another.
Used in scenes.structure (Relationship diagram): Relations, causes, arguments or dependencies.
Used in scenes.annotated_source (Annotated text): A text, a quotation or a ticket that must be read closely.
Used in scenes.program (Code and program state): A program's execution, analysis or transformation that must be followed.
Used in scenes.table (Table): A dataset or alternatives whose rows and columns are the actual object of comparison.
Used in scenes.timeline (Timeline): Facts or steps that matter by their order.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "Highlight on {target}",
    "verifiedWith": []
  },
  "bindable": [
    "target",
    "interval"
  ],
  "degradesTo": null,
  "derived": {},
  "description": "Emphasis on a primitive, node, span or interval; a declarative pointer.",
  "example": {
    "id": "h1",
    "interval": [
      1,
      2
    ],
    "target": "f",
    "type": "highlight"
  },
  "factual": [],
  "family": "annotation",
  "frame": "any",
  "frames": [
    "any"
  ],
  "props": {
    "interval": {
      "items": {
        "type": "number"
      },
      "maxItems": 2,
      "minItems": 2,
      "type": "array"
    },
    "target": {
      "description": "primitiveId, or primitiveId.nodeId / .spanId; a bar by index or category (bars.2, bars.gain), a scatter point by index, a grid cell (g.1,2)",
      "type": "string"
    },
    "tone": {
      "default": "accent",
      "enum": [
        "accent",
        "tension"
      ],
      "type": "string"
    },
    "ttlMs": {
      "description": "auto-fade; omit for persistent",
      "type": "integer"
    }
  },
  "renderer": "svg",
  "status": "experimental",
  "tags": [
    "annotation"
  ],
  "type": "highlight",
  "version": 1
}
```
