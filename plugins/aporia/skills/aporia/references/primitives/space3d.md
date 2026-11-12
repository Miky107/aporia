# Primitive space3d
Used in scenes.space (3D): An object in space: a molecule, a part, a structure.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "3D space with {derived.objects} objects",
    "verifiedWith": []
  },
  "bindable": [],
  "degradesTo": "table",
  "derived": {
    "objects": "objects in the space (group children included)"
  },
  "description": "A 3D space with an orbit camera and objects (box, sphere, cylinder, cone, torus, plane, arrow, line, points, tube, extrude, lathe, surface z=f(x,y), parametric r(t), molecule, label, group). Every number may be an expression of the params. scene-runtime draws nothing for it: it reserves the region and hands the widget resolved props; without WebGL it degrades to an isometric sketch, then to a table of objects. Clicking an object is a select with its id.",
  "example": {
    "axes": false,
    "camera": {
      "fov": 40,
      "orbit": true,
      "position": [
        4,
        3,
        5
      ],
      "target": [
        0,
        0,
        0
      ]
    },
    "grid": true,
    "id": "s3",
    "objects": [
      {
        "height": 3,
        "id": "femur",
        "label": "Femur",
        "material": "bone",
        "position": [
          0,
          1.5,
          0
        ],
        "radius": 0.3,
        "shape": "cylinder"
      },
      {
        "height": 3,
        "id": "tibia",
        "label": "Tibia",
        "material": "bone",
        "pivot": [
          0,
          0,
          0
        ],
        "position": [
          0,
          -1.5,
          0
        ],
        "radius": 0.3,
        "rotation": [
          0,
          0,
          "$flexion * pi / 180"
        ],
        "shape": "cylinder"
      },
      {
        "id": "acl",
        "label": "ACL",
        "material": "accent",
        "path": [
          [
            -0.2,
            0,
            0
          ],
          [
            "0.2 * cos($flexion*pi/180)",
            -0.4,
            0
          ]
        ],
        "radius": 0.05,
        "shape": "tube"
      },
      {
        "from": [
          0,
          0,
          0
        ],
        "id": "f",
        "label": "Force",
        "material": "tension",
        "shape": "arrow",
        "to": [
          0,
          "$force",
          0
        ]
      }
    ],
    "pick": true,
    "type": "space3d"
  },
  "factual": [],
  "family": "structure",
  "frame": "self",
  "frames": [
    "self"
  ],
  "props": {
    "axes": {
      "default": false,
      "type": "boolean"
    },
    "camera": {
      "additionalProperties": false,
      "properties": {
        "fov": {
          "description": "vertical field of view in degrees",
          "type": [
            "number",
            "string"
          ]
        },
        "orbit": {
          "default": true,
          "type": "boolean"
        },
        "position": {
          "items": {
            "type": [
              "number",
              "string"
            ]
          },
          "maxItems": 3,
          "minItems": 3,
          "type": "array"
        },
        "target": {
          "items": {
            "type": [
              "number",
              "string"
            ]
          },
          "maxItems": 3,
          "minItems": 3,
          "type": "array"
        }
      },
      "type": "object"
    },
    "caption": {
      "maxLength": 140,
      "type": "string"
    },
    "grid": {
      "default": false,
      "type": "boolean"
    },
    "objects": {
      "description": "at most 400 objects in total (group children included) and about 50000 generated vertices",
      "items": {
        "additionalProperties": false,
        "properties": {
          "atoms": {
            "items": {
              "additionalProperties": false,
              "properties": {
                "el": {
                  "description": "chemical element symbol",
                  "pattern": "^[A-Z][a-z]?$",
                  "type": "string"
                },
                "pos": {
                  "items": {
                    "type": [
                      "number",
                      "string"
                    ]
                  },
                  "maxItems": 3,
                  "minItems": 3,
                  "type": "array"
                }
              },
              "required": [
                "el",
                "pos"
              ],
              "type": "object"
            },
            "maxItems": 120,
            "type": "array"
          },
          "bonds": {
            "description": "[i, j, order] between atoms",
            "items": {
              "items": {
                "minimum": 0,
                "type": "integer"
              },
              "maxItems": 3,
              "minItems": 2,
              "type": "array"
            },
            "maxItems": 200,
            "type": "array"
          },
          "children": {
            "description": "objects of a group",
            "items": {
              "type": "object"
            },
            "maxItems": 400,
            "type": "array"
          },
          "depth": {
            "description": "extrude depth",
            "type": [
              "number",
              "string"
            ]
          },
          "from": {
            "description": "arrow origin; line and points shapes use path",
            "items": {
              "type": [
                "number",
                "string"
              ]
            },
            "maxItems": 3,
            "minItems": 3,
            "type": "array"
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
            "description": "name of the object (selection, callouts, table)",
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
          "opacity": {
            "type": [
              "number",
              "string"
            ]
          },
          "outline": {
            "description": "2D contour of an extrude",
            "items": {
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
            "maxItems": 200,
            "minItems": 3,
            "type": "array"
          },
          "path": {
            "description": "points of a line, points cloud or tube",
            "items": {
              "items": {
                "type": [
                  "number",
                  "string"
                ]
              },
              "maxItems": 3,
              "minItems": 3,
              "type": "array"
            },
            "maxItems": 200,
            "minItems": 2,
            "type": "array"
          },
          "pick": {
            "description": "false excludes this object and its descendants from selection; frame pick must still be enabled",
            "type": "boolean"
          },
          "pivot": {
            "description": "rotation and scale centre",
            "items": {
              "type": [
                "number",
                "string"
              ]
            },
            "maxItems": 3,
            "minItems": 3,
            "type": "array"
          },
          "position": {
            "items": {
              "type": [
                "number",
                "string"
              ]
            },
            "maxItems": 3,
            "minItems": 3,
            "type": "array"
          },
          "profile": {
            "description": "[radius, y] profile of a lathe",
            "items": {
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
            "maxItems": 200,
            "minItems": 2,
            "type": "array"
          },
          "r": {
            "description": "Curve [x(t), y(t), z(t)], or surface [x(u,v), y(u,v), z(u,v)]; explicit Cartesian coordinates",
            "items": {
              "maxLength": 200,
              "type": "string"
            },
            "maxItems": 3,
            "minItems": 3,
            "type": "array"
          },
          "radius": {
            "type": [
              "number",
              "string"
            ]
          },
          "radiusTop": {
            "type": [
              "number",
              "string"
            ]
          },
          "resolution": {
            "description": "surface grid cells per side",
            "maximum": 120,
            "minimum": 2,
            "type": "integer"
          },
          "rotation": {
            "description": "Euler XYZ in radians",
            "items": {
              "type": [
                "number",
                "string"
              ]
            },
            "maxItems": 3,
            "minItems": 3,
            "type": "array"
          },
          "samples": {
            "maximum": 2000,
            "minimum": 2,
            "type": "integer"
          },
          "scale": {
            "description": "uniform number or [x, y, z]",
            "items": {
              "type": [
                "number",
                "string"
              ]
            },
            "type": [
              "number",
              "string",
              "array"
            ]
          },
          "segments": {
            "maximum": 128,
            "minimum": 3,
            "type": "integer"
          },
          "shape": {
            "enum": [
              "box",
              "sphere",
              "cylinder",
              "cone",
              "torus",
              "plane",
              "arrow",
              "line",
              "points",
              "tube",
              "extrude",
              "lathe",
              "surface",
              "parametric",
              "molecule",
              "label",
              "group"
            ],
            "type": "string"
          },
          "size": {
            "description": "box [x, y, z] or plane [w, h]",
            "items": {
              "type": [
                "number",
                "string"
              ]
            },
            "maxItems": 3,
            "minItems": 2,
            "type": "array"
          },
          "tRange": {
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
          "text": {
            "description": "content of a label",
            "maxLength": 60,
            "type": "string"
          },
          "to": {
            "description": "arrow endpoint; line and points shapes use path",
            "items": {
              "type": [
                "number",
                "string"
              ]
            },
            "maxItems": 3,
            "minItems": 3,
            "type": "array"
          },
          "tube": {
            "description": "torus tube radius",
            "type": [
              "number",
              "string"
            ]
          },
          "uRange": {
            "description": "Surface r(u,v) first parameter interval",
            "items": {
              "type": "number"
            },
            "maxItems": 2,
            "minItems": 2,
            "type": "array"
          },
          "vRange": {
            "description": "Surface r(u,v) second parameter interval",
            "items": {
              "type": "number"
            },
            "maxItems": 2,
            "minItems": 2,
            "type": "array"
          },
          "visible": {
            "type": [
              "boolean",
              "string"
            ]
          },
          "xRange": {
            "items": {
              "type": "number"
            },
            "maxItems": 2,
            "minItems": 2,
            "type": "array"
          },
          "yRange": {
            "items": {
              "type": "number"
            },
            "maxItems": 2,
            "minItems": 2,
            "type": "array"
          },
          "z": {
            "description": "surface height z = f(x, y), an expression in x, y and $params",
            "maxLength": 200,
            "type": "string"
          }
        },
        "required": [
          "id",
          "shape"
        ],
        "type": "object"
      },
      "maxItems": 400,
      "minItems": 1,
      "type": "array"
    },
    "pick": {
      "default": false,
      "description": "clicking an object selects its id",
      "type": "boolean"
    }
  },
  "renderer": "external",
  "status": "experimental",
  "tags": [
    "spatial",
    "continuous"
  ],
  "type": "space3d",
  "version": 1
}
```
