# Primitive graph-nodes
Used in scenes.structure (Relationship diagram): Relations, causes, arguments or dependencies.
Used in scenes.program (Code and program state): A program's execution, analysis or transformation that must be followed.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "Graph of {nodes.length} nodes and {edges.length} edges; selected {selected} with {derived.degree} neighbors",
    "verifiedWith": []
  },
  "bindable": [
    "selected",
    "step"
  ],
  "degradesTo": "table",
  "derived": {
    "degree": "degree of selected"
  },
  "description": "Nodes and edges with automatic layout (or given x/y); selection highlights a node and its neighbors, or one edge; a bound step walks a process stage by stage; a tap on a node or an edge is reported as the reader's selection.",
  "example": {
    "edges": [
      {
        "from": "a",
        "to": "b"
      }
    ],
    "id": "gr",
    "nodes": [
      {
        "id": "a"
      },
      {
        "id": "b"
      }
    ],
    "type": "graph-nodes"
  },
  "factual": [
    "nodes"
  ],
  "family": "structure",
  "frame": "self",
  "frames": [
    "self"
  ],
  "props": {
    "edges": {
      "items": {
        "properties": {
          "dashed": {
            "description": "dashed line: a missing, proposed or uncertain link",
            "type": "boolean"
          },
          "directed": {
            "type": "boolean"
          },
          "from": {
            "type": "string"
          },
          "id": {
            "description": "name for selected, callouts and taps; default <from>-<to>",
            "type": "string"
          },
          "label": {
            "type": "string"
          },
          "reversed": {
            "description": "draw the edge to -> from; true, a nonzero number or a $param (a toggle flips it)",
            "type": [
              "boolean",
              "number",
              "string"
            ]
          },
          "stage": {
            "minimum": 0,
            "type": "integer"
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
          "to"
        ],
        "type": "object"
      },
      "type": "array"
    },
    "layout": {
      "default": "layered",
      "enum": [
        "force",
        "layered",
        "circular"
      ],
      "type": "string"
    },
    "nodes": {
      "items": {
        "properties": {
          "accept": {
            "description": "double outline, as an accepting state",
            "type": "boolean"
          },
          "id": {
            "type": "string"
          },
          "label": {
            "type": "string"
          },
          "stage": {
            "description": "step at which this node becomes current; later stages are dimmed",
            "minimum": 0,
            "type": "integer"
          },
          "sub": {
            "description": "second, quieter line under the label inside the node",
            "maxLength": 60,
            "type": "string"
          },
          "tone": {
            "description": "ink | accent | tension | muted; accent and tension also tint the fill",
            "type": "string"
          },
          "x": {
            "description": "given position, a share of the width; set x and y on every node to keep the authored arrangement",
            "maximum": 1,
            "minimum": 0,
            "type": "number"
          },
          "y": {
            "description": "given position, a share of the height (0 top)",
            "maximum": 1,
            "minimum": 0,
            "type": "number"
          }
        },
        "required": [
          "id"
        ],
        "type": "object"
      },
      "maxItems": 40,
      "type": "array"
    },
    "selected": {
      "description": "node id, or an edge id (<from>-<to> by default) to accent one edge",
      "type": "string"
    },
    "step": {
      "description": "current stage of a step-through, number or $param; the node and edges with this stage are accented, later ones dimmed",
      "type": [
        "number",
        "string"
      ]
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
    "relational",
    "discrete"
  ],
  "type": "graph-nodes",
  "version": 1
}
```
