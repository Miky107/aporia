# Primitive table
Used in scenes.table (Table): A dataset or alternatives whose rows and columns are the actual object of comparison.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "Table of {rows.length} rows and {columns.length} columns",
    "verifiedWith": []
  },
  "bindable": [
    "highlightRow",
    "sortBy"
  ],
  "degradesTo": null,
  "derived": {},
  "description": "Small sortable table; last-resort structure and universal degradation target.",
  "example": {
    "columns": [
      {
        "key": "n",
        "label": "n"
      },
      {
        "key": "s",
        "label": "sum"
      }
    ],
    "id": "tb",
    "rows": [
      {
        "n": 4,
        "s": 1.75
      }
    ],
    "type": "table"
  },
  "factual": [
    "columns",
    "rows"
  ],
  "family": "structure",
  "frame": "self",
  "frames": [
    "self"
  ],
  "props": {
    "columns": {
      "items": {
        "properties": {
          "key": {
            "type": "string"
          },
          "label": {
            "type": "string"
          },
          "unit": {
            "type": "string"
          },
          "width": {
            "description": "relative width (1 = an average column); absent, columns share the width by the length of their text, and long cells wrap",
            "exclusiveMinimum": 0,
            "maximum": 10,
            "type": "number"
          }
        },
        "required": [
          "key",
          "label"
        ],
        "type": "object"
      },
      "maxItems": 8,
      "type": "array"
    },
    "diffFrom": {
      "description": "row ids of the version this one is compared with; rows whose id is not listed are marked as new once",
      "items": {
        "type": "string"
      },
      "maxItems": 50,
      "type": "array"
    },
    "highlightRow": {
      "description": "row to light: its index (after sorting) or its `_id`",
      "type": [
        "integer",
        "string"
      ]
    },
    "rows": {
      "description": "one object per row keyed by column; `_id` names the row (diffs, callouts) so a data column may be called `id`, `_prov` stamps where the row comes from",
      "items": {
        "additionalProperties": true,
        "properties": {
          "_id": {
            "pattern": "^[A-Za-z][A-Za-z0-9_-]{0,40}$",
            "type": "string"
          },
          "_prov": {
            "description": "provenance seal: your word, your move on the figure, measured by you, your untested assumption, a source, computed, proposed by Aporia",
            "enum": [
              "person",
              "person-figure",
              "measured",
              "assumed",
              "source",
              "computed",
              "aporia"
            ],
            "type": "string"
          },
          "_tone": {
            "description": "paint of the row's text: accent for what holds, tension for what fails or is pending, muted for what is set aside",
            "enum": [
              "ink",
              "accent",
              "tension",
              "muted"
            ],
            "type": "string"
          },
          "_toneWhen": {
            "additionalProperties": false,
            "description": "the row's tone by value, the shared toneWhen shape: `then` while the expression `when` is non-zero, else `else` (default `_tone`)",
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
          }
        },
        "type": "object"
      },
      "maxItems": 50,
      "type": "array"
    },
    "sortBy": {
      "type": "string"
    }
  },
  "renderer": "svg",
  "status": "experimental",
  "tags": [
    "tabular",
    "discrete"
  ],
  "type": "table",
  "version": 1
}
```
