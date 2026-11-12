# Primitive parts-map
Used in scenes.device (Authored SVG and assembled objects): A custom 2D composition of mathematical objects, diagrams, source material or articulated physical parts.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "Map of {regions.length} parts and {flows.length} flows",
    "verifiedWith": []
  },
  "bindable": [
    "step"
  ],
  "degradesTo": "table",
  "derived": {
    "parts": "number of parts"
  },
  "description": "A physical object as its labelled parts in their real spatial arrangement (chambers of an organ, sections of a device, regions of a map), with directed flows between parts; a bound step walks the flow part by part.",
  "example": {
    "flows": [
      {
        "from": "a",
        "to": "b"
      }
    ],
    "id": "pm",
    "regions": [
      {
        "id": "a",
        "label": "Inlet",
        "points": [
          [
            5,
            30
          ],
          [
            40,
            30
          ],
          [
            40,
            70
          ],
          [
            5,
            70
          ]
        ]
      },
      {
        "center": [
          72,
          50
        ],
        "id": "b",
        "kind": "ellipse",
        "label": "Outlet",
        "radii": [
          22,
          18
        ]
      }
    ],
    "type": "parts-map"
  },
  "factual": [
    "regions",
    "flows"
  ],
  "family": "structure",
  "frame": "self",
  "frames": [
    "self"
  ],
  "props": {
    "aspect": {
      "default": 1.4,
      "description": "width / height of the 100 x 100 box as drawn",
      "maximum": 2.5,
      "minimum": 0.5,
      "type": "number"
    },
    "flows": {
      "description": "directed movement from one part to another (blood, fuel, heat, people)",
      "items": {
        "properties": {
          "from": {
            "type": "string"
          },
          "label": {
            "maxLength": 24,
            "type": "string"
          },
          "stage": {
            "minimum": 0,
            "type": "integer"
          },
          "to": {
            "type": "string"
          }
        },
        "required": [
          "from",
          "to"
        ],
        "type": "object"
      },
      "maxItems": 16,
      "type": "array"
    },
    "regions": {
      "description": "the parts, drawn in a 100 x 100 box (x right, y down) where they really sit relative to each other",
      "items": {
        "properties": {
          "center": {
            "description": "ellipse centre in 0..100",
            "items": {
              "maximum": 100,
              "minimum": 0,
              "type": "number"
            },
            "maxItems": 2,
            "minItems": 2,
            "type": "array"
          },
          "id": {
            "type": "string"
          },
          "kind": {
            "default": "polygon",
            "enum": [
              "polygon",
              "ellipse"
            ],
            "type": "string"
          },
          "label": {
            "description": "name of the part in the reader's language",
            "maxLength": 24,
            "type": "string"
          },
          "points": {
            "description": "polygon outline as [x, y] pairs in 0..100",
            "items": {
              "items": {
                "maximum": 100,
                "minimum": 0,
                "type": "number"
              },
              "maxItems": 2,
              "minItems": 2,
              "type": "array"
            },
            "maxItems": 24,
            "minItems": 3,
            "type": "array"
          },
          "radii": {
            "description": "ellipse [rx, ry] in 0..50",
            "items": {
              "exclusiveMinimum": 0,
              "maximum": 50,
              "type": "number"
            },
            "maxItems": 2,
            "minItems": 2,
            "type": "array"
          },
          "smooth": {
            "default": false,
            "description": "round the polygon into an organic outline",
            "type": "boolean"
          },
          "stage": {
            "description": "step at which this part becomes current; later stages are dimmed",
            "minimum": 0,
            "type": "integer"
          },
          "tone": {
            "default": "muted",
            "enum": [
              "muted",
              "accent",
              "tension"
            ],
            "type": "string"
          }
        },
        "required": [
          "id",
          "label"
        ],
        "type": "object"
      },
      "maxItems": 12,
      "minItems": 1,
      "type": "array"
    },
    "step": {
      "description": "current stage of a step-through, number or $param; the part and flows with this stage are accented, later ones dimmed",
      "type": [
        "number",
        "string"
      ]
    }
  },
  "renderer": "svg",
  "status": "experimental",
  "tags": [
    "spatial",
    "relational",
    "discrete"
  ],
  "type": "parts-map",
  "version": 1
}
```
