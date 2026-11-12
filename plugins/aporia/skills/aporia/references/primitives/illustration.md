# Primitive illustration
Used in scenes.program (Code and program state): A program's execution, analysis or transformation that must be followed.
Used in scenes.device (Authored SVG and assembled objects): A custom 2D composition of mathematical objects, diagrams, source material or articulated physical parts.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "Illustration with {derived.parts} parts",
    "verifiedWith": []
  },
  "bindable": [
    "showGhost"
  ],
  "degradesTo": "table",
  "derived": {
    "hidden": "parts hidden right now (visible false or reveal)",
    "parts": "number of parts drawn"
  },
  "description": "An authored SVG composition of mathematical objects, diagrams, source fragments or physical parts, drawn with path, rect, circle, ellipse, polygon, polyline, line, text and group. Parts may rotate, move, scale, fade or appear with params; anchors follow their part and links are redrawn between anchors. Semantic ink, accent, tension and muted marks are flat and theme-aware; physical materials retain surface shading. Use a caption to identify an approximate physical schematic when applicable.",
  "example": {
    "anchors": [
      {
        "at": [
          40,
          125
        ],
        "id": "closer_a",
        "part": "frame"
      },
      {
        "at": [
          180,
          134
        ],
        "id": "closer_b",
        "part": "door"
      }
    ],
    "caption": "Door hinge seen from above. Approximate sketch.",
    "id": "hinge",
    "links": [
      {
        "from": "closer_a",
        "id": "closer",
        "material": "steel",
        "spring": true,
        "to": "closer_b",
        "tone": "$angle > 60 ? 'tension' : 'steel'",
        "width": 4
      }
    ],
    "parts": [
      {
        "el": "rect",
        "height": 40,
        "id": "frame",
        "label": "Frame",
        "material": "wood",
        "width": 60,
        "x": 20,
        "y": 120
      },
      {
        "cx": 90,
        "cy": 140,
        "el": "circle",
        "id": "pin",
        "label": "Pin",
        "material": "steel",
        "r": 9
      },
      {
        "children": [
          {
            "el": "rect",
            "height": 16,
            "id": "door",
            "label": "Leaf",
            "material": "wood",
            "rx": 3,
            "width": 260,
            "x": 95,
            "y": 132
          },
          {
            "cx": 330,
            "cy": 140,
            "el": "circle",
            "id": "handle",
            "label": "Handle",
            "material": "metal",
            "r": 6
          }
        ],
        "el": "group",
        "ghost": true,
        "id": "leaf",
        "transform": {
          "about": [
            90,
            140
          ],
          "rotate": "-$angle"
        }
      }
    ],
    "type": "illustration",
    "viewBox": [
      400,
      300
    ]
  },
  "factual": [
    "caption"
  ],
  "family": "structure",
  "frame": "self",
  "frames": [
    "self"
  ],
  "props": {
    "anchors": {
      "description": "points pinned to a part; they follow its transforms and its groups'",
      "items": {
        "additionalProperties": false,
        "properties": {
          "at": {
            "description": "[x, y] in drawing coordinates at the rest pose",
            "items": {
              "type": "number"
            },
            "maxItems": 2,
            "minItems": 2,
            "type": "array"
          },
          "id": {
            "pattern": "^[A-Za-z][A-Za-z0-9_-]{0,40}$",
            "type": "string"
          },
          "label": {
            "maxLength": 40,
            "type": "string"
          },
          "part": {
            "description": "id of the part the anchor rides",
            "type": "string"
          }
        },
        "required": [
          "id",
          "part",
          "at"
        ],
        "type": "object"
      },
      "maxItems": 60,
      "type": "array"
    },
    "caption": {
      "description": "one line under the drawing; say that it is approximate when it is not to scale",
      "maxLength": 140,
      "type": "string"
    },
    "links": {
      "description": "strokes between two anchors redrawn every render (ligaments, cables, belts; springs with spring: true)",
      "items": {
        "additionalProperties": false,
        "properties": {
          "coils": {
            "description": "zigzag count of a spring",
            "maximum": 40,
            "minimum": 2,
            "type": "integer"
          },
          "from": {
            "description": "anchor id",
            "type": "string"
          },
          "id": {
            "pattern": "^[A-Za-z][A-Za-z0-9_-]{0,40}$",
            "type": "string"
          },
          "label": {
            "maxLength": 40,
            "type": "string"
          },
          "material": {
            "enum": [
              "bone",
              "cartilage",
              "muscle",
              "ligament",
              "tissue",
              "fluid",
              "membrane",
              "metal",
              "steel",
              "plastic",
              "glass",
              "wood",
              "concrete",
              "rubber",
              "paper",
              "screen",
              "wire",
              "light",
              "accent",
              "tension",
              "muted",
              "ink",
              "ghost"
            ],
            "type": "string"
          },
          "reveal": {
            "type": "boolean"
          },
          "spring": {
            "description": "draw as a zigzag coil",
            "type": "boolean"
          },
          "to": {
            "description": "anchor id",
            "type": "string"
          },
          "tone": {
            "description": "material name or text expression",
            "type": "string"
          },
          "visible": {
            "type": [
              "boolean",
              "string"
            ]
          },
          "width": {
            "description": "stroke width in drawing units",
            "type": [
              "number",
              "string"
            ]
          }
        },
        "required": [
          "id",
          "from",
          "to"
        ],
        "type": "object"
      },
      "maxItems": 40,
      "type": "array"
    },
    "parts": {
      "description": "drawn in order (later on top). Groups nest up to 4 levels; 150 parts in total and 60000 path characters at most",
      "items": {
        "additionalProperties": false,
        "properties": {
          "anchor": {
            "enum": [
              "start",
              "middle",
              "end"
            ],
            "type": "string"
          },
          "children": {
            "description": "parts of a group (el: group); same shape as a part",
            "items": {
              "type": "object"
            },
            "maxItems": 150,
            "type": "array"
          },
          "cx": {
            "type": [
              "number",
              "string"
            ]
          },
          "cy": {
            "type": [
              "number",
              "string"
            ]
          },
          "d": {
            "description": "path data: only M L H V C S Q T A Z commands and numbers",
            "maxLength": 20000,
            "type": "string"
          },
          "el": {
            "enum": [
              "path",
              "rect",
              "circle",
              "ellipse",
              "polygon",
              "polyline",
              "line",
              "text",
              "group"
            ],
            "type": "string"
          },
          "fill": {
            "description": "false draws the outline only",
            "type": "boolean"
          },
          "ghost": {
            "description": "also draw this part dashed at the initial params (reference pose)",
            "type": "boolean"
          },
          "height": {
            "type": [
              "number",
              "string"
            ]
          },
          "id": {
            "pattern": "^[A-Za-z][A-Za-z0-9_-]{0,40}$",
            "type": "string"
          },
          "label": {
            "description": "name of the part in the reader's language (for selection, callouts and the description)",
            "maxLength": 40,
            "type": "string"
          },
          "material": {
            "description": "named material (SCENES §4.2); never a raw colour",
            "enum": [
              "bone",
              "cartilage",
              "muscle",
              "ligament",
              "tissue",
              "fluid",
              "membrane",
              "metal",
              "steel",
              "plastic",
              "glass",
              "wood",
              "concrete",
              "rubber",
              "paper",
              "screen",
              "wire",
              "light",
              "accent",
              "tension",
              "muted",
              "ink",
              "ghost"
            ],
            "type": "string"
          },
          "opacity": {
            "description": "0..1, number or expression",
            "type": [
              "number",
              "string"
            ]
          },
          "pattern": {
            "description": "hatch lays diagonal lines over the fill (a section cut, a removed or hidden part); a text part set in `paper` reads white on a dark fill",
            "enum": [
              "hatch"
            ],
            "type": "string"
          },
          "points": {
            "description": "polygon or polyline vertices as [x, y] pairs",
            "items": {
              "items": {
                "type": "number"
              },
              "maxItems": 2,
              "minItems": 2,
              "type": "array"
            },
            "maxItems": 200,
            "minItems": 2,
            "type": "array"
          },
          "r": {
            "type": [
              "number",
              "string"
            ]
          },
          "reveal": {
            "description": "hidden while the figure's question is open; appears when revealed",
            "type": "boolean"
          },
          "rx": {
            "type": [
              "number",
              "string"
            ]
          },
          "ry": {
            "type": [
              "number",
              "string"
            ]
          },
          "size": {
            "description": "font size of a text part",
            "maximum": 96,
            "minimum": 6,
            "type": "number"
          },
          "strokeWidth": {
            "maximum": 40,
            "minimum": 0,
            "type": "number"
          },
          "text": {
            "description": "content of a text part",
            "maxLength": 60,
            "type": "string"
          },
          "tone": {
            "description": "material override that may follow the params: a material name or a text expression such as \"$flexion > 25 ? 'muted' : 'accent'\"",
            "type": "string"
          },
          "transform": {
            "additionalProperties": false,
            "description": "applied about the part's own coordinates, inside its groups' transforms",
            "properties": {
              "about": {
                "description": "pivot [x, y] of the rotation and the scale",
                "items": {
                  "type": [
                    "number",
                    "string"
                  ]
                },
                "maxItems": 2,
                "minItems": 2,
                "type": "array"
              },
              "rotate": {
                "description": "degrees, clockwise; number or expression",
                "type": [
                  "number",
                  "string"
                ]
              },
              "scale": {
                "type": [
                  "number",
                  "string"
                ]
              },
              "translate": {
                "items": {
                  "type": [
                    "number",
                    "string"
                  ]
                },
                "maxItems": 2,
                "minItems": 2,
                "type": "array"
              }
            },
            "type": "object"
          },
          "visible": {
            "description": "boolean or expression; 0 hides the part",
            "type": [
              "boolean",
              "string"
            ]
          },
          "width": {
            "type": [
              "number",
              "string"
            ]
          },
          "x": {
            "type": [
              "number",
              "string"
            ]
          },
          "x1": {
            "type": [
              "number",
              "string"
            ]
          },
          "x2": {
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
          },
          "y1": {
            "type": [
              "number",
              "string"
            ]
          },
          "y2": {
            "type": [
              "number",
              "string"
            ]
          }
        },
        "required": [
          "id",
          "el"
        ],
        "type": "object"
      },
      "maxItems": 150,
      "minItems": 1,
      "type": "array"
    },
    "showGhost": {
      "description": "whether `ghost: true` parts draw their reference pose; a boolean or an expression such as $ghost (a toggle)",
      "type": [
        "boolean",
        "string"
      ]
    },
    "viewBox": {
      "description": "[width, height] of the drawing's own coordinate space (x right, y down); fitted to the canvas keeping its aspect",
      "items": {
        "exclusiveMinimum": 0,
        "maximum": 4000,
        "type": "number"
      },
      "maxItems": 2,
      "minItems": 2,
      "type": "array"
    }
  },
  "renderer": "svg",
  "status": "experimental",
  "tags": [
    "spatial",
    "continuous",
    "discrete"
  ],
  "type": "illustration",
  "version": 1
}
```
