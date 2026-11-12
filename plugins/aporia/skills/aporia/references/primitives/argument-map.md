# Primitive argument-map
Used in scenes.structure (Relationship diagram): Relations, causes, arguments or dependencies.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "Argument with {grounds.length} grounds and {rebuttals.length} rebuttals; {derived.unsupported} without warrant",
    "verifiedWith": []
  },
  "bindable": [
    "hidden"
  ],
  "degradesTo": "tree",
  "derived": {
    "unsupported": "grounds without warrant"
  },
  "description": "Toulmin-style map: claim, grounds, warrant, rebuttal; its own frame.",
  "example": {
    "claim": {
      "id": "c",
      "text": "The value comes from the work"
    },
    "grounds": [
      {
        "id": "g1",
        "text": "…"
      }
    ],
    "id": "am",
    "rebuttals": [],
    "type": "argument-map",
    "warrants": []
  },
  "factual": [
    "claim",
    "grounds",
    "warrants",
    "rebuttals"
  ],
  "family": "structure",
  "frame": "self",
  "frames": [
    "self"
  ],
  "props": {
    "claim": {
      "required": [
        "id",
        "text"
      ],
      "type": "object"
    },
    "grounds": {
      "items": {
        "required": [
          "id",
          "text"
        ],
        "type": "object"
      },
      "type": "array"
    },
    "hidden": {
      "description": "node ids hidden for the socratic 'point to it' interaction",
      "items": {
        "type": "string"
      },
      "type": "array"
    },
    "rebuttals": {
      "description": "an empty text draws an open dashed slot the person is invited to fill",
      "items": {
        "required": [
          "id",
          "text",
          "against"
        ],
        "type": "object"
      },
      "type": "array"
    },
    "warrants": {
      "items": {
        "required": [
          "id",
          "text",
          "links"
        ],
        "type": "object"
      },
      "type": "array"
    }
  },
  "renderer": "svg",
  "status": "experimental",
  "tags": [
    "relational",
    "textual"
  ],
  "type": "argument-map",
  "version": 1
}
```
