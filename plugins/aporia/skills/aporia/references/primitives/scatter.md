# Primitive scatter
Used in scenes.graph (Coordinate plot): A quantity that changes with another.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "{derived.count} points",
    "verifiedWith": []
  },
  "bindable": [
    "radius",
    "where.min",
    "where.max"
  ],
  "degradesTo": "table",
  "derived": {
    "count": "number of well-formed points kept by `where`",
    "slope": "least-squares slope over well-formed points",
    "total": "number of well-formed points"
  },
  "description": "Points from observed (x, y) pairs on an axes frame; object points carry a label, hover info and their own tone.",
  "example": {
    "id": "sc",
    "on": "ax",
    "points": [
      [
        1,
        2
      ],
      [
        2,
        3.5
      ],
      [
        3,
        3.9
      ]
    ],
    "tone": "accent",
    "type": "scatter"
  },
  "factual": [],
  "family": "mark",
  "frame": "axes",
  "frames": [
    "axes"
  ],
  "props": {
    "on": {
      "type": "string"
    },
    "points": {
      "description": "[x, y] pairs, or {x, y, label?, info?, tone?, toneWhen?} rows (x, y may be expressions; extra keys feed `where`), or a model.data key",
      "items": {
        "oneOf": [
          {
            "items": {
              "type": "number"
            },
            "maxItems": 2,
            "minItems": 2,
            "type": "array"
          },
          {
            "additionalProperties": true,
            "properties": {
              "info": {
                "maxLength": 120,
                "type": "string"
              },
              "label": {
                "maxLength": 40,
                "type": "string"
              },
              "tone": {
                "enum": [
                  "ink",
                  "accent",
                  "tension",
                  "muted"
                ],
                "type": "string"
              },
              "toneWhen": {
                "additionalProperties": false,
                "description": "the row's tone by value, as the primitive-level toneWhen",
                "properties": {
                  "else": {
                    "enum": [
                      "ink",
                      "accent",
                      "tension",
                      "muted"
                    ],
                    "type": "string"
                  },
                  "then": {
                    "enum": [
                      "ink",
                      "accent",
                      "tension",
                      "muted"
                    ],
                    "type": "string"
                  },
                  "when": {
                    "maxLength": 400,
                    "minLength": 1,
                    "type": "string"
                  }
                },
                "required": [
                  "when",
                  "then"
                ],
                "type": "object"
              },
              "x": {
                "type": [
                  "number",
                  "string"
                ]
              },
              "y": {
                "type": [
                  "number",
                  "string"
                ]
              }
            },
            "required": [
              "x",
              "y"
            ],
            "type": "object"
          }
        ]
      },
      "maxItems": 500,
      "type": [
        "array",
        "string"
      ]
    },
    "radius": {
      "default": 3,
      "maximum": 12,
      "minimum": 1,
      "type": [
        "number",
        "string"
      ]
    },
    "tone": {
      "default": "accent",
      "enum": [
        "ink",
        "accent",
        "tension",
        "muted"
      ],
      "type": "string"
    },
    "where": {
      "description": "fade the points whose row `key` falls outside [min, max]; bounds may be $params (a year slider)",
      "properties": {
        "key": {
          "type": "string"
        },
        "max": {
          "type": [
            "number",
            "string"
          ]
        },
        "min": {
          "type": [
            "number",
            "string"
          ]
        }
      },
      "required": [
        "key"
      ],
      "type": "object"
    }
  },
  "renderer": "svg",
  "status": "experimental",
  "tags": [
    "continuous",
    "spatial",
    "tabular"
  ],
  "type": "scatter",
  "version": 1
}
```
