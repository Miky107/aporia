# Primitive assembly
Used in scenes.device (Authored SVG and assembled objects): A custom 2D composition of mathematical objects, diagrams, source material or articulated physical parts.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "Assembly of {pieces.length} parts with {joints.length} joints",
    "verifiedWith": []
  },
  "bindable": [
    "step",
    "showGhost"
  ],
  "degradesTo": "table",
  "derived": {
    "active": "number of pieces in their active tone",
    "pieces": "number of pieces",
    "taut": "number of bands pulled to their rest length"
  },
  "description": "A physical thing drawn as shaded pieces in their real arrangement (organ, limb, machine, apparatus), with joints that rotate, slide or scale pieces from a param, numbered callouts, flows along channels, force arrows sized by params and stages a step walks; prefer it to a chart when the question is how something is built or moves.",
  "example": {
    "callouts": [
      {
        "target": "arm",
        "variants": [
          {
            "text": "Arm raised",
            "when": "$angle > 40"
          }
        ]
      },
      {
        "target": "base"
      },
      {
        "target": "cord",
        "variants": [
          {
            "text": "Cord taut",
            "when": "$angle > 20"
          }
        ]
      }
    ],
    "id": "lever",
    "joints": [
      {
        "id": "hinge",
        "max": 60,
        "min": 0,
        "pivot": [
          50,
          48
        ],
        "value": "$angle"
      }
    ],
    "pieces": [
      {
        "id": "base",
        "label": "Base",
        "material": "metal",
        "points": [
          [
            24,
            80
          ],
          [
            76,
            80
          ],
          [
            84,
            94
          ],
          [
            16,
            94
          ]
        ],
        "round": 2,
        "shape": "outline",
        "smooth": false
      },
      {
        "active": "$angle > 40",
        "bulbs": [
          1.4,
          1
        ],
        "from": [
          50,
          48
        ],
        "id": "arm",
        "joint": "hinge",
        "label": "Arm",
        "material": "metal",
        "shape": "capsule",
        "taper": 0.3,
        "to": [
          92,
          48
        ],
        "width": 8
      },
      {
        "from": [
          50,
          86
        ],
        "id": "cord",
        "label": "Cord",
        "material": "fiber",
        "rest": 52,
        "shape": "band",
        "taut": "$angle > 20",
        "to": [
          88,
          48
        ],
        "toJoint": "hinge",
        "width": 2.4
      }
    ],
    "type": "assembly"
  },
  "factual": [
    "pieces",
    "callouts"
  ],
  "family": "structure",
  "frame": "self",
  "frames": [
    "self"
  ],
  "props": {
    "callouts": {
      "description": "numbered badges in side columns with a leader to a piece; never overlap",
      "items": {
        "additionalProperties": false,
        "properties": {
          "target": {
            "description": "piece id",
            "type": "string"
          },
          "text": {
            "description": "label; defaults to the piece label",
            "maxLength": 60,
            "type": "string"
          },
          "variants": {
            "description": "alternative text shown while `when` holds; the first true one wins",
            "items": {
              "additionalProperties": false,
              "properties": {
                "text": {
                  "maxLength": 60,
                  "type": "string"
                },
                "when": {
                  "description": "expression over $params",
                  "type": "string"
                }
              },
              "required": [
                "when",
                "text"
              ],
              "type": "object"
            },
            "maxItems": 3,
            "type": "array"
          }
        },
        "required": [
          "target"
        ],
        "type": "object"
      },
      "maxItems": 8,
      "type": "array"
    },
    "flows": {
      "description": "particles or arrows moving along a tube, band or outline (blood, fuel, current, signal)",
      "items": {
        "additionalProperties": false,
        "properties": {
          "active": {
            "description": "expression over $params; the flow is drawn only while it holds",
            "type": [
              "boolean",
              "number",
              "string"
            ]
          },
          "along": {
            "description": "piece id whose path is followed",
            "type": "string"
          },
          "count": {
            "default": 3,
            "maximum": 6,
            "minimum": 1,
            "type": "integer"
          },
          "reverse": {
            "default": false,
            "type": "boolean"
          },
          "stage": {
            "description": "step from which the flow runs",
            "minimum": 0,
            "type": "integer"
          },
          "tone": {
            "default": "accent",
            "enum": [
              "accent",
              "tension",
              "ink"
            ],
            "type": "string"
          }
        },
        "required": [
          "along"
        ],
        "type": "object"
      },
      "maxItems": 6,
      "type": "array"
    },
    "forces": {
      "description": "arrows acting on a piece (force, velocity, flux) whose length and direction follow the params, so a change in magnitude or a regime switch is seen",
      "items": {
        "additionalProperties": false,
        "properties": {
          "active": {
            "description": "expression over $params; the arrow is drawn only while it holds",
            "type": [
              "boolean",
              "number",
              "string"
            ]
          },
          "angle": {
            "default": 0,
            "description": "direction in degrees, number or expression over $params: 0 right, 90 down, -90 up, 180 left",
            "type": [
              "number",
              "string"
            ]
          },
          "at": {
            "description": "piece id the arrow starts from",
            "type": "string"
          },
          "label": {
            "description": "short name beside the tip in the reader's language",
            "maxLength": 28,
            "type": "string"
          },
          "magnitude": {
            "description": "length in box units, number or expression over $params (such as \"$force * 0.4\"); 0 hides it, negative flips it; drawn at most 60",
            "type": [
              "number",
              "string"
            ]
          },
          "max": {
            "description": "the longest the arrow gets over the params' range, so the drawing keeps room for it",
            "exclusiveMinimum": 0,
            "maximum": 60,
            "type": "number"
          },
          "offset": {
            "description": "[dx, dy] in box units from the piece centre to the arrow base; turns with the piece",
            "items": {
              "type": "number"
            },
            "maxItems": 2,
            "minItems": 2,
            "type": "array"
          },
          "relative": {
            "default": false,
            "description": "measure the angle in the piece's frame, so the arrow turns with its joint",
            "type": "boolean"
          },
          "stage": {
            "description": "step from which the arrow shows",
            "minimum": 0,
            "type": "integer"
          },
          "tone": {
            "default": "ink",
            "enum": [
              "accent",
              "tension",
              "ink"
            ],
            "type": "string"
          },
          "variants": {
            "description": "alternative label shown while `when` holds (a regime or threshold state); the first true one wins",
            "items": {
              "additionalProperties": false,
              "properties": {
                "text": {
                  "maxLength": 28,
                  "type": "string"
                },
                "when": {
                  "description": "expression over $params",
                  "type": "string"
                }
              },
              "required": [
                "when",
                "text"
              ],
              "type": "object"
            },
            "maxItems": 3,
            "type": "array"
          }
        },
        "required": [
          "at",
          "magnitude"
        ],
        "type": "object"
      },
      "maxItems": 6,
      "type": "array"
    },
    "joints": {
      "description": "how pieces move; a joint with a parent moves with it (kinematic chain)",
      "items": {
        "additionalProperties": false,
        "properties": {
          "id": {
            "type": "string"
          },
          "keepPivot": {
            "default": false,
            "description": "the written pivot is exact; otherwise a pivot a few units off the contact is moved onto it",
            "type": "boolean"
          },
          "kind": {
            "default": "rotate",
            "description": "rotate degrees about pivot; slide a fraction 0..1 along path (write value as a fraction, such as \"$stroke / 60\"); scale factor about pivot",
            "enum": [
              "rotate",
              "slide",
              "scale"
            ],
            "type": "string"
          },
          "max": {
            "description": "upper limit the value is clamped to",
            "type": "number"
          },
          "min": {
            "description": "lower limit the value is clamped to",
            "type": "number"
          },
          "parent": {
            "description": "joint this one rides on",
            "type": "string"
          },
          "path": {
            "description": "slide track as [x, y] offsets from where its pieces are drawn: start at [0, 0], draw the pieces at value 0, and end at the offset they reach at value 1",
            "items": {
              "items": {
                "type": "number"
              },
              "maxItems": 2,
              "minItems": 2,
              "type": "array"
            },
            "maxItems": 12,
            "minItems": 2,
            "type": "array"
          },
          "pivot": {
            "description": "rotation or scale centre in 0..100",
            "items": {
              "type": "number"
            },
            "maxItems": 2,
            "minItems": 2,
            "type": "array"
          },
          "pivotAt": {
            "description": "pin the pivot to a spot on a piece instead of a point: \"piece.from\" or \"piece.to\" (a capsule's cap centre, a band or tube end) or \"piece\" (its centre); the joint where two parts meet sits at their shared contact",
            "type": "string"
          },
          "value": {
            "description": "number, $param or expression over $params",
            "type": [
              "number",
              "string"
            ]
          }
        },
        "required": [
          "id",
          "value"
        ],
        "type": "object"
      },
      "maxItems": 16,
      "type": "array"
    },
    "notes": {
      "description": "small orientation words placed in the box (top, front, inflow)",
      "items": {
        "additionalProperties": false,
        "properties": {
          "at": {
            "items": {
              "type": "number"
            },
            "maxItems": 2,
            "minItems": 2,
            "type": "array"
          },
          "text": {
            "maxLength": 20,
            "type": "string"
          }
        },
        "required": [
          "text",
          "at"
        ],
        "type": "object"
      },
      "maxItems": 4,
      "type": "array"
    },
    "pieces": {
      "description": "the parts, drawn in order (later on top), placed where they really sit; coordinates are [x, y] in 0..100 with the same unit on both axes (x right, y down) and the drawing is fitted to them",
      "items": {
        "additionalProperties": false,
        "properties": {
          "active": {
            "description": "expression over $params; when true the piece takes activeTone (contracting, loaded, open)",
            "type": [
              "boolean",
              "number",
              "string"
            ]
          },
          "activeTone": {
            "default": "tension",
            "enum": [
              "accent",
              "tension"
            ],
            "type": "string"
          },
          "bulbs": {
            "default": 1,
            "description": "capsule: how much each end swells over the shaft, [start, end] or one for both (1 = flush, 1.5 = a knob or head)",
            "oneOf": [
              {
                "maximum": 3,
                "minimum": 0.5,
                "type": "number"
              },
              {
                "items": {
                  "maximum": 3,
                  "minimum": 0.5,
                  "type": "number"
                },
                "maxItems": 2,
                "minItems": 2,
                "type": "array"
              }
            ]
          },
          "center": {
            "description": "ellipse centre",
            "items": {
              "type": "number"
            },
            "maxItems": 2,
            "minItems": 2,
            "type": "array"
          },
          "from": {
            "description": "band or capsule start",
            "items": {
              "type": "number"
            },
            "maxItems": 2,
            "minItems": 2,
            "type": "array"
          },
          "fromJoint": {
            "description": "joint the band start rides on",
            "type": "string"
          },
          "id": {
            "type": "string"
          },
          "joint": {
            "description": "joint whose motion this piece follows",
            "type": "string"
          },
          "label": {
            "description": "name of the part in the reader's language",
            "maxLength": 28,
            "type": "string"
          },
          "lobes": {
            "default": 1,
            "description": "capsule: 2 splits an end into two rounded lobes (condyles, a forked end), [start, end] or one for both",
            "oneOf": [
              {
                "maximum": 2,
                "minimum": 1,
                "type": "integer"
              },
              {
                "items": {
                  "maximum": 2,
                  "minimum": 1,
                  "type": "integer"
                },
                "maxItems": 2,
                "minItems": 2,
                "type": "array"
              }
            ]
          },
          "material": {
            "default": "tissue",
            "description": "shading; fiber is a tendon, cord or belt; ghost is a dashed outline for a hidden or previous position",
            "enum": [
              "tissue",
              "muscle",
              "bone",
              "cartilage",
              "fluid",
              "metal",
              "glass",
              "fiber",
              "ghost"
            ],
            "type": "string"
          },
          "points": {
            "description": "[x, y] pairs in 0..100 traced around (outline) or along (tube) the part",
            "items": {
              "items": {
                "type": "number"
              },
              "maxItems": 2,
              "minItems": 2,
              "type": "array"
            },
            "maxItems": 20,
            "minItems": 2,
            "type": "array"
          },
          "radii": {
            "description": "ellipse [rx, ry]",
            "items": {
              "exclusiveMinimum": 0,
              "maximum": 60,
              "type": "number"
            },
            "maxItems": 2,
            "minItems": 2,
            "type": "array"
          },
          "rest": {
            "description": "band length; taut and in tension tone when its ends are this far apart, slack arc otherwise",
            "exclusiveMinimum": 0,
            "maximum": 200,
            "type": "number"
          },
          "round": {
            "default": 1.2,
            "description": "outline or tube with smooth false: corner radius in box units, so even machined parts have softened corners",
            "maximum": 20,
            "minimum": 0,
            "type": "number"
          },
          "roundness": {
            "default": 2,
            "description": "ellipse: 2 is a true ellipse, 3..5 a rounded box (chambers, housings, cells)",
            "maximum": 8,
            "minimum": 1,
            "type": "number"
          },
          "shape": {
            "default": "outline",
            "description": "outline: smooth closed shape through points; capsule: rounded rod from `from` to `to`, `width` thick, shaped by taper, bulbs and lobes (long bones, rods, limbs, pistons); ellipse: centre and radii, squared off by roundness; tube: smooth open channel through points; band: strap from `from` to `to` that sags when shorter than rest",
            "enum": [
              "outline",
              "ellipse",
              "capsule",
              "band",
              "tube"
            ],
            "type": "string"
          },
          "smooth": {
            "default": true,
            "description": "curve through the points; false gives straight edges with corners rounded by `round` (machined flat faces only; organic parts stay smooth)",
            "type": "boolean"
          },
          "stage": {
            "description": "step at which this piece is current (lit); later stages are dimmed",
            "minimum": 0,
            "type": "integer"
          },
          "taper": {
            "default": 0,
            "description": "capsule: how much the shaft narrows from `from` to `to` (0 = straight)",
            "maximum": 0.9,
            "minimum": 0,
            "type": "number"
          },
          "taut": {
            "description": "band: expression over $params that decides taut (tension tone) or slack, instead of the distance between its ends",
            "type": [
              "boolean",
              "number",
              "string"
            ]
          },
          "tautTone": {
            "default": "tension",
            "description": "band: how it shows when taut; plain keeps its material (a ligament that is simply holding)",
            "enum": [
              "tension",
              "accent",
              "plain"
            ],
            "type": "string"
          },
          "to": {
            "description": "band or capsule end",
            "items": {
              "type": "number"
            },
            "maxItems": 2,
            "minItems": 2,
            "type": "array"
          },
          "toJoint": {
            "description": "joint the band end rides on",
            "type": "string"
          },
          "visible": {
            "description": "boolean or expression over $params; false hides the piece, its callouts and its flows",
            "type": [
              "boolean",
              "number",
              "string"
            ]
          },
          "width": {
            "default": 3,
            "description": "capsule, tube or band thickness in box units",
            "exclusiveMinimum": 0,
            "maximum": 40,
            "type": "number"
          }
        },
        "required": [
          "id",
          "label"
        ],
        "type": "object"
      },
      "maxItems": 16,
      "minItems": 1,
      "type": "array"
    },
    "showGhost": {
      "description": "whether `ghost` pieces show; a boolean or an expression such as $ghost (a toggle); absent, they always do",
      "type": [
        "boolean",
        "string"
      ]
    },
    "step": {
      "description": "current stage, number or $param; the pieces with this stage are lit and later ones dimmed",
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
    "continuous",
    "discrete"
  ],
  "type": "assembly",
  "version": 1
}
```
