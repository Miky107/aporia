# Primitive sandbox
Used in scenes.sandbox (Sandbox): A responsive custom composition, linked SVG/canvas/3D views, direct manipulation or a simulation needing a program.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "Programmed figure with {readouts.length} readouts",
    "verifiedWith": []
  },
  "bindable": [],
  "degradesTo": "text-frame",
  "derived": {},
  "description": "A custom programmed composition for responsive layouts, linked SVG/canvas/3D views, direct manipulation or simulations whose behavior needs code. The module default-exports setup(ctx) and reads ctx.params, writes ctx.setReadout(key, value); controls stay scene interactions. Runs with no network, storage, host or shell access; its readouts are hidden until revealed and marked as computed by the figure's code (not verified). scene-runtime draws nothing: it reserves the region; if the code fails or is slow the figure falls back to `fallback`.",
  "example": {
    "aspect": 1.5,
    "code": "export default function setup(ctx) { const c = document.createElement('canvas'); ctx.root.append(c); ctx.onParams((p) => ctx.setReadout('period', 2 * Math.PI * Math.sqrt(p.length / 9.81))); }",
    "fallback": "A pendulum swings; its period grows with the square root of its length.",
    "id": "sim",
    "libs": [],
    "readouts": [
      {
        "key": "period",
        "label": "Period",
        "unit": "s"
      }
    ],
    "type": "sandbox"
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
      "description": "width / height of the drawing area",
      "maximum": 3,
      "minimum": 0.4,
      "type": "number"
    },
    "assets": {
      "description": "Project asset references registered through aporia_asset; available as data URLs in ctx.assets",
      "items": {
        "pattern": "^sha256:[a-f0-9]{64}$",
        "type": "string"
      },
      "maxItems": 16,
      "type": "array"
    },
    "caption": {
      "maxLength": 140,
      "type": "string"
    },
    "code": {
      "description": "ES module text, at most 30 kB",
      "maxLength": 30000,
      "minLength": 20,
      "type": "string"
    },
    "fallback": {
      "description": "what the figure shows when the code cannot run: a sentence, or a whole layer-1 scene spec",
      "type": [
        "string",
        "object"
      ]
    },
    "libs": {
      "description": "libraries served by the shell and passed as ctx.lib",
      "items": {
        "enum": [
          "three",
          "d3",
          "stage",
          "math",
          "stage3d"
        ],
        "type": "string"
      },
      "maxItems": 5,
      "type": "array"
    },
    "readouts": {
      "items": {
        "additionalProperties": false,
        "properties": {
          "key": {
            "pattern": "^[A-Za-z][A-Za-z0-9_]{0,30}$",
            "type": "string"
          },
          "label": {
            "maxLength": 40,
            "type": "string"
          },
          "unit": {
            "maxLength": 20,
            "type": "string"
          }
        },
        "required": [
          "key",
          "label"
        ],
        "type": "object"
      },
      "maxItems": 3,
      "type": "array"
    }
  },
  "renderer": "external",
  "status": "experimental",
  "tags": [
    "spatial",
    "continuous"
  ],
  "type": "sandbox",
  "version": 1
}
```
