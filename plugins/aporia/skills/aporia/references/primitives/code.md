# Primitive code
Used in scenes.program (Code and program state): A program's execution, analysis or transformation that must be followed.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "{lang} code of {derived.lines} lines",
    "verifiedWith": []
  },
  "bindable": [
    "focus",
    "selected"
  ],
  "degradesTo": "text-frame",
  "derived": {
    "focused": "first focused line (0 when none)",
    "lines": "number of lines"
  },
  "description": "A program shown as numbered lines with lightweight syntax colouring; spans (a line, or a column range of it) can be selected, predicted on and targeted by callouts; focus lights lines, dim fades them. Prefer it to annotated-text when the thing to understand is a program.",
  "example": {
    "focus": [
      "$step"
    ],
    "id": "bs",
    "lang": "python",
    "spans": [
      {
        "from": 8,
        "id": "middle",
        "label": "Midpoint",
        "line": 4,
        "to": 28
      },
      {
        "id": "loop",
        "line": 3
      }
    ],
    "text": "def search(xs, x):\n    lo, hi = 0, len(xs) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if xs[mid] < x:\n            lo = mid + 1\n        else:\n            hi = mid - 1\n    return lo",
    "title": "search.py",
    "type": "code"
  },
  "factual": [],
  "family": "structure",
  "frame": "self",
  "frames": [
    "self"
  ],
  "props": {
    "dim": {
      "description": "lines to fade (1-based)",
      "items": {
        "type": [
          "integer",
          "string"
        ]
      },
      "maxItems": 200,
      "type": "array"
    },
    "focus": {
      "description": "lines to light (1-based); a string is an expression such as $step",
      "items": {
        "type": [
          "integer",
          "string"
        ]
      },
      "maxItems": 40,
      "type": "array"
    },
    "lang": {
      "default": "plain",
      "enum": [
        "plain",
        "javascript",
        "typescript",
        "python",
        "java",
        "c",
        "cpp",
        "csharp",
        "go",
        "rust",
        "sql",
        "bash",
        "json",
        "yaml",
        "html",
        "css",
        "mlir"
      ],
      "type": "string"
    },
    "selected": {
      "description": "span id(s) shown as selected",
      "items": {
        "type": "string"
      },
      "type": [
        "string",
        "array"
      ]
    },
    "spans": {
      "description": "addressable fragments: a whole line, or columns [from, to) of it (0-based, `to` exclusive)",
      "items": {
        "additionalProperties": false,
        "properties": {
          "from": {
            "minimum": 0,
            "type": "integer"
          },
          "id": {
            "pattern": "^[A-Za-z][A-Za-z0-9_-]{0,40}$",
            "type": "string"
          },
          "label": {
            "description": "short note drawn muted at the right end of the span's line when the line leaves room; a callout at the span lands there, beside the code",
            "maxLength": 40,
            "type": "string"
          },
          "line": {
            "description": "1-based line of the text",
            "minimum": 1,
            "type": "integer"
          },
          "to": {
            "minimum": 1,
            "type": "integer"
          }
        },
        "required": [
          "id",
          "line"
        ],
        "type": "object"
      },
      "maxItems": 40,
      "type": "array"
    },
    "startLine": {
      "default": 1,
      "description": "number of the first line",
      "minimum": 1,
      "type": "integer"
    },
    "text": {
      "description": "the source, lines split on \\n",
      "maxLength": 6000,
      "minLength": 1,
      "type": "string"
    },
    "title": {
      "description": "file name or caption above the code",
      "maxLength": 60,
      "type": "string"
    }
  },
  "renderer": "svg",
  "status": "experimental",
  "tags": [
    "textual",
    "discrete"
  ],
  "type": "code",
  "version": 1
}
```
