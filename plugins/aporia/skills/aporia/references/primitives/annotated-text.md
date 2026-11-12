# Primitive annotated-text
Used in scenes.annotated_source (Annotated text): A text, a quotation or a ticket that must be read closely.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "Text with {spans.length} marked spans, {derived.hiddenCount} hidden",
    "verifiedWith": []
  },
  "bindable": [
    "hidden"
  ],
  "degradesTo": "table",
  "derived": {
    "hiddenCount": "hidden spans"
  },
  "description": "Text with addressable spans; the truth model is the structure of the text (R-02).",
  "example": {
    "id": "at",
    "on": "tf",
    "spans": [
      {
        "end": 7,
        "id": "s1",
        "role": "subject",
        "start": 0
      }
    ],
    "type": "annotated-text"
  },
  "factual": [
    "spans"
  ],
  "family": "structure",
  "frame": "text-frame",
  "frames": [
    "text-frame"
  ],
  "props": {
    "hidden": {
      "items": {
        "type": "string"
      },
      "type": "array"
    },
    "links": {
      "items": {
        "properties": {
          "from": {
            "type": "string"
          },
          "label": {
            "type": "string"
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
      "type": "array"
    },
    "on": {
      "type": "string"
    },
    "roleTags": {
      "default": true,
      "description": "false hides the role tags beside the lines",
      "type": "boolean"
    },
    "spans": {
      "items": {
        "properties": {
          "end": {
            "type": "integer"
          },
          "id": {
            "type": "string"
          },
          "role": {
            "description": "what the span is; shown as a small tag beside its line unless a callout already names it",
            "type": "string"
          },
          "start": {
            "type": "integer"
          },
          "tone": {
            "description": "highlight colour; omit to cycle accent, tension, ink by role",
            "enum": [
              "accent",
              "tension",
              "muted",
              "ink"
            ],
            "type": "string"
          }
        },
        "required": [
          "id",
          "start",
          "end"
        ],
        "type": "object"
      },
      "maxItems": 80,
      "type": "array"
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
    "textual"
  ],
  "type": "annotated-text",
  "version": 1
}
```
