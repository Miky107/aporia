# Primitive stage
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "{caption}",
    "verifiedWith": []
  },
  "bindable": [],
  "degradesTo": "text-frame",
  "derived": {},
  "description": "A reusable visual composition with stable objects, groups, measured layout, whole-expression mathematics, linked viewports and explicit choreography. Uses the same browser/SVG kernel as ctx.stage. Read the composition guide before authoring. Presentation states are chosen by the conversation, without automatic navigation controls. External WebGL views require actual host-browser inspection.",
  "example": {
    "composition": {
      "nodes": [
        {
          "id": "mark",
          "kind": "circle",
          "radius": 24,
          "role": "accent",
          "x": 120,
          "y": 100
        }
      ]
    },
    "id": "composition",
    "type": "stage"
  },
  "factual": [],
  "family": "structure",
  "frame": "self",
  "frames": [
    "self"
  ],
  "props": {
    "aspect": {
      "default": 1.5,
      "maximum": 3,
      "minimum": 0.4,
      "type": "number"
    },
    "caption": {
      "maxLength": 140,
      "type": "string"
    },
    "composition": {
      "additionalProperties": true,
      "description": "Stage definition validated by @aporia/scene-stage before publication and rendering. See composition guide for objects, layouts, mathematics, coordinates, bindings and viewports.",
      "properties": {
        "nodes": {
          "items": {
            "additionalProperties": true,
            "properties": {
              "id": {
                "pattern": "^[A-Za-z][\\w-]{0,60}$",
                "type": "string"
              }
            },
            "required": [
              "id"
            ],
            "type": "object"
          },
          "maxItems": 400,
          "minItems": 1,
          "type": "array"
        }
      },
      "required": [
        "nodes"
      ],
      "type": "object"
    },
    "fallback": {
      "maxLength": 500,
      "type": "string"
    }
  },
  "renderer": "external",
  "status": "experimental",
  "tags": [
    "spatial",
    "continuous",
    "discrete",
    "temporal",
    "textual",
    "relational",
    "tabular"
  ],
  "type": "stage",
  "version": 1
}
```
