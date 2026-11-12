# Primitive timeline
Used in scenes.timeline (Timeline): Facts or steps that matter by their order.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "Timeline with {events.length} events between {range[0]} and {range[1]}; selected {selected}",
    "verifiedWith": []
  },
  "bindable": [
    "selected",
    "range"
  ],
  "degradesTo": "table",
  "derived": {
    "gap": "time to previous event"
  },
  "description": "Dated events on a horizontal axis with zoom and one selected event.",
  "example": {
    "events": [
      {
        "at": "1789-07-14",
        "id": "e1",
        "label": "Bastille"
      }
    ],
    "id": "tl",
    "type": "timeline"
  },
  "factual": [
    "events"
  ],
  "family": "structure",
  "frame": "self",
  "frames": [
    "self"
  ],
  "props": {
    "events": {
      "items": {
        "properties": {
          "at": {
            "description": "ISO 8601 or number",
            "type": "string"
          },
          "end": {
            "description": "end of a span, ISO 8601 or number; drawn as a bar",
            "type": "string"
          },
          "id": {
            "type": "string"
          },
          "label": {
            "type": "string"
          },
          "lane": {
            "description": "named row; any event with a lane switches to one row per lane",
            "maxLength": 40,
            "type": "string"
          },
          "state": {
            "description": "done solid, pending dashed and hollow, missed in tension",
            "enum": [
              "plain",
              "done",
              "pending",
              "missed"
            ]
          }
        },
        "required": [
          "id",
          "at",
          "label"
        ],
        "type": "object"
      },
      "maxItems": 60,
      "type": "array"
    },
    "range": {
      "maxItems": 2,
      "minItems": 2,
      "type": "array"
    },
    "selected": {
      "type": "string"
    }
  },
  "renderer": "svg",
  "status": "experimental",
  "tags": [
    "temporal",
    "discrete"
  ],
  "type": "timeline",
  "version": 1
}
```
