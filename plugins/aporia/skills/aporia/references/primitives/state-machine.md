# Primitive state-machine
Used in scenes.simulation (Simulation): A process that unfolds over time; with `play` it visibly advances.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "Automaton with {states.length} states, at {current}, input {input}",
    "verifiedWith": []
  },
  "bindable": [
    "current",
    "input"
  ],
  "degradesTo": "graph-nodes",
  "derived": {
    "accepted": "whether input is accepted"
  },
  "description": "States, transitions and the current state; stepping follows the model's transition table.",
  "example": {
    "current": "q0",
    "id": "sm",
    "states": [
      {
        "id": "q0"
      },
      {
        "accepting": true,
        "id": "q1"
      }
    ],
    "transitions": [
      {
        "from": "q0",
        "on": "a",
        "to": "q1"
      }
    ],
    "type": "state-machine"
  },
  "factual": [
    "states"
  ],
  "family": "structure",
  "frame": "self",
  "frames": [
    "self"
  ],
  "props": {
    "current": {
      "description": "state id or $param",
      "type": [
        "string"
      ]
    },
    "input": {
      "description": "input string being consumed",
      "type": "string"
    },
    "states": {
      "items": {
        "properties": {
          "accepting": {
            "type": "boolean"
          },
          "id": {
            "type": "string"
          },
          "label": {
            "type": "string"
          }
        },
        "required": [
          "id"
        ],
        "type": "object"
      },
      "type": "array"
    },
    "transitions": {
      "items": {
        "properties": {
          "dashed": {
            "description": "dashed: a missing or proposed transition, drawn but never taken",
            "type": "boolean"
          },
          "from": {
            "type": "string"
          },
          "match": {
            "description": "consume one character of this class instead of the literal on; a literal of the same length wins",
            "enum": [
              "letter",
              "digit",
              "alnum",
              "space",
              "any"
            ],
            "type": "string"
          },
          "on": {
            "description": "symbol consumed (several characters allowed), or the label of a class given in match",
            "type": "string"
          },
          "to": {
            "type": "string"
          },
          "tone": {
            "description": "ink | accent | tension | muted",
            "type": "string"
          }
        },
        "required": [
          "from",
          "to",
          "on"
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
    "temporal",
    "discrete"
  ],
  "type": "state-machine",
  "version": 1
}
```
