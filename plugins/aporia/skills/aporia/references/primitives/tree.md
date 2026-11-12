# Primitive tree
Used in scenes.structure (Relationship diagram): Relations, causes, arguments or dependencies.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "Tree of depth {derived.depth} with {derived.leaves} leaves",
    "verifiedWith": []
  },
  "bindable": [
    "collapsedBelow"
  ],
  "degradesTo": "graph-nodes",
  "derived": {
    "depth": "tree depth",
    "leaves": "leaf count"
  },
  "description": "Rooted tree: derivations, hierarchies, decision trees.",
  "example": {
    "id": "t",
    "nodes": [
      {
        "id": "S"
      },
      {
        "id": "NP",
        "parent": "S"
      }
    ],
    "root": "S",
    "type": "tree"
  },
  "factual": [
    "nodes"
  ],
  "family": "structure",
  "frame": "self",
  "frames": [
    "self"
  ],
  "props": {
    "collapsedBelow": {
      "type": [
        "integer",
        "string"
      ]
    },
    "nodes": {
      "items": {
        "properties": {
          "id": {
            "type": "string"
          },
          "label": {
            "type": "string"
          },
          "parent": {
            "type": "string"
          }
        },
        "required": [
          "id"
        ],
        "type": "object"
      },
      "maxItems": 80,
      "type": "array"
    },
    "orientation": {
      "description": "vertical (default) puts the root at the top; horizontal puts it at the left, for deep trees or long labels",
      "enum": [
        "vertical",
        "horizontal"
      ],
      "type": "string"
    },
    "root": {
      "type": "string"
    }
  },
  "renderer": "svg",
  "status": "experimental",
  "structuralChecks": [
    "acyclic",
    "connected",
    "spans_all_tokens"
  ],
  "tags": [
    "relational",
    "discrete"
  ],
  "type": "tree",
  "version": 1
}
```
