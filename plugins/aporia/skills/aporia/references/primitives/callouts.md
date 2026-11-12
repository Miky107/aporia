# Primitive callouts
Used in scenes.graph (Coordinate plot): A quantity that changes with another.
Used in scenes.geometry (Geometry): Shapes, coordinates, mathematical arrays and geometric measures.
Used in scenes.structure (Relationship diagram): Relations, causes, arguments or dependencies.
Used in scenes.annotated_source (Annotated text): A text, a quotation or a ticket that must be read closely.
Used in scenes.program (Code and program state): A program's execution, analysis or transformation that must be followed.
Used in scenes.space (3D): An object in space: a molecule, a part, a structure.
Used in scenes.device (Authored SVG and assembled objects): A custom 2D composition of mathematical objects, diagrams, source material or articulated physical parts.
Used in scenes.timeline (Timeline): Facts or steps that matter by their order.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "{derived.count} numbered callouts",
    "verifiedWith": []
  },
  "bindable": [],
  "degradesTo": null,
  "derived": {
    "count": "callouts drawn",
    "placed": "callouts whose target was found"
  },
  "description": "Numbered labels in side columns outside the drawing, each with a leader line to a target `<primitive>.<piece>` (or a whole primitive): an illustration's anchor, part or link, a code line or span, a table row, a bar row (`<bar>.<category>`, led to the tip of its bar), a space3d object, a graph's node or edge (`<from>-<to>`), a tree node, a state, a timeline event, an argument-map claim, ground, warrant or rebuttal, a parts-map region, an annotated-text span. Placed left or right automatically, sorted so leaders never cross. An axes or number-line takes an axis mark (`ax.x=2`); a point, segment or vector named whole gets a leader to its dot or middle; an assembly takes its pieces. A `state` may follow the params; states marked `reveal` stay hidden while the question is open. The primitive itself is held back until the answer unless `revealAfter: \"never\"`, so callouts that only name parts should set it.",
  "example": {
    "id": "notes",
    "items": [
      {
        "label": "Leaflet",
        "n": 1,
        "state": "$pressure > 8 ? 'open' : 'closed'",
        "target": "valve.leaflet"
      },
      {
        "label": "Chordae tendineae",
        "n": 2,
        "sub": "holds the leaflet",
        "target": "valve.chord"
      },
      {
        "label": "Flow",
        "n": 3,
        "reveal": true,
        "state": "$pressure > 8 ? 'passes' : 'held back'",
        "target": "valve.flow"
      }
    ],
    "type": "callouts"
  },
  "factual": [
    "items"
  ],
  "family": "annotation",
  "frame": "any",
  "frames": [
    "any"
  ],
  "props": {
    "items": {
      "items": {
        "additionalProperties": false,
        "properties": {
          "label": {
            "description": "short name read beside the number; wraps onto up to three lines. Put the explanation in `sub`",
            "maxLength": 60,
            "minLength": 1,
            "type": "string"
          },
          "n": {
            "description": "number shown in the badge and quoted by the assistant",
            "maximum": 99,
            "minimum": 1,
            "type": "integer"
          },
          "reveal": {
            "description": "hide the state while the question is open",
            "type": "boolean"
          },
          "state": {
            "description": "text after the label that may follow the params: literal or \"$flexion > 25 ? 'slack' : 'taut'\"",
            "maxLength": 160,
            "type": "string"
          },
          "sub": {
            "description": "quieter note under the label (number + title + subtitle), wrapped to as many lines as the column has room for, up to six",
            "maxLength": 140,
            "type": "string"
          },
          "target": {
            "description": "<primitiveId>.<sub-id>, e.g. knee.acl_top, code.L4, prices.r2, s3.tibia, pipeline.parse, pipeline.lex-parse; an axis mark of an axes or number-line as ax.x=2 or ax.y=0.5; a point, segment or vector named whole gets a leader to its dot or middle",
            "pattern": "^[a-z][a-z0-9_-]{0,30}(\\.[A-Za-z0-9_.=-]{1,41})?$",
            "type": "string"
          }
        },
        "required": [
          "n",
          "target",
          "label"
        ],
        "type": "object"
      },
      "maxItems": 12,
      "minItems": 1,
      "type": "array"
    }
  },
  "renderer": "svg",
  "status": "experimental",
  "tags": [
    "annotation"
  ],
  "type": "callouts",
  "version": 1
}
```
