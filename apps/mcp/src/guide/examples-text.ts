// Complete, validated SceneSpecs the guide shows for the representations made of nodes, text, code, rows, parts and
// events: one per representation, on generic topics. examples.test.ts runs each through the gate aporia_show uses.
import type { GuideExample } from "./examples.js";

const STEP = { init: 0, range: [0, 3], step: 1 };

const NOTICE =
  "Your account will be closed today. Click the link below and type your password to keep it.";

export const TEXT_EXAMPLES: readonly GuideExample[] = [
  {
    representation: "structure",
    topic: "What a web page request goes through",
    spec: {
      model: { kind: "custom", params: { step: STEP } },
      primitives: [
        {
          type: "graph-nodes",
          id: "web",
          layout: "layered",
          step: "$step",
          nodes: [
            { id: "browser", label: "Browser", stage: 0 },
            { id: "dns", label: "Name lookup", stage: 1 },
            { id: "server", label: "Web server", stage: 2 },
            { id: "db", label: "Database", stage: 3 },
          ],
          edges: [
            { from: "browser", to: "dns", label: "name", stage: 1 },
            { from: "dns", to: "server", label: "address", stage: 2 },
            { from: "server", to: "db", label: "query", stage: 3 },
          ],
        },
      ],
      interaction: [{ kind: "stepper", label: "Stage", sets: "step" }],
      question: {
        text: "Which stage would you blame first if the page takes ten seconds to appear?",
        expects: { kind: "choice_free" },
      },
    },
  },
  {
    representation: "structure",
    topic: "How a parcel travels from the order to the door, with notes on the stages",
    spec: {
      model: { kind: "custom", params: { step: { init: 0, range: [0, 4], step: 1 } } },
      primitives: [
        {
          type: "graph-nodes",
          id: "parcel",
          layout: "layered",
          step: "$step",
          nodes: [
            { id: "order", label: "Order placed", stage: 0 },
            { id: "warehouse", label: "Warehouse", stage: 1 },
            { id: "hub", label: "Sorting hub", stage: 2 },
            { id: "van", label: "Delivery van", stage: 3 },
            { id: "door", label: "Your door", stage: 4 },
          ],
          edges: [
            { from: "order", to: "warehouse", label: "pick", stage: 1 },
            { from: "warehouse", to: "hub", label: "truck", stage: 2 },
            { from: "hub", to: "van", label: "route", stage: 3 },
            { from: "van", to: "door", label: "drop", stage: 4 },
          ],
        },
        {
          type: "callouts",
          id: "notes",
          items: [
            {
              n: 1,
              target: "parcel.warehouse",
              label: "Packed",
              sub: "a person or a robot finds the item on a shelf and boxes it",
            },
            {
              n: 2,
              target: "parcel.hub",
              label: "Sorted",
              sub: "barcodes are scanned and parcels for one area go into one cage",
            },
            {
              n: 3,
              target: "parcel.van",
              label: "Last mile",
              sub: "one stop for every parcel on the route, door after door, in traffic",
            },
          ],
        },
      ],
      interaction: [{ kind: "stepper", label: "Stage", sets: "step" }],
      question: {
        text: "Which stage do you think costs the most per parcel?",
        expects: { kind: "choice_free" },
      },
    },
  },
  {
    representation: "annotated_source",
    topic: "The signs of a phishing message",
    spec: {
      primitives: [
        { type: "text-frame", id: "mail", text: NOTICE },
        {
          type: "annotated-text",
          id: "marks",
          on: "mail",
          spans: [
            { id: "threat", start: 0, end: 34, role: "pressure" },
            { id: "link", start: 35, end: 55, role: "request" },
            { id: "secret", start: 56, end: 90, role: "request" },
          ],
        },
      ],
      question: {
        text: "Which fragment asks for something a real bank never asks for?",
        expects: { kind: "span_ref" },
      },
    },
  },
  {
    representation: "program",
    topic: "The average of a list",
    spec: {
      model: { kind: "custom", params: { step: { init: 2, range: [1, 5], step: 1 } } },
      primitives: [
        {
          type: "code",
          id: "avg",
          lang: "python",
          title: "average.py",
          text: "def average(xs):\n    total = 0\n    for x in xs:\n        total += x\n    return total / len(xs)",
          spans: [
            { id: "loop", line: 3 },
            { id: "divide", line: 5, label: "Division" },
          ],
          focus: ["$step"],
        },
        {
          type: "callouts",
          id: "notes",
          items: [
            { n: 1, target: "avg.loop", label: "Visits every item" },
            { n: 2, target: "avg.divide", label: "Fails on an empty list" },
          ],
        },
      ],
      interaction: [{ kind: "stepper", label: "Line", sets: "step" }],
      question: {
        text: "What happens when xs is an empty list?",
        expects: { kind: "choice_free" },
      },
    },
  },
  {
    representation: "table",
    topic: "Where water boils at three altitudes",
    spec: {
      primitives: [
        {
          type: "table",
          id: "boil",
          columns: [
            { key: "place", label: "Place" },
            { key: "altitude", label: "Altitude", unit: "m" },
            { key: "boils", label: "Water boils at", unit: "°C" },
          ],
          rows: [
            { _id: "coast", place: "Sea level", altitude: 0, boils: 100, _prov: "source" },
            { _id: "town", place: "Mountain town", altitude: 2000, boils: 93, _prov: "computed" },
            { _id: "peak", place: "High peak", altitude: 4000, boils: 87, _prov: "assumed" },
          ],
        },
      ],
      question: {
        text: "Which of these numbers would you check before trusting the table?",
        expects: { kind: "choice_free" },
      },
    },
  },
  {
    representation: "device",
    topic: "A simple electric circuit",
    spec: {
      model: { kind: "custom", params: { step: STEP } },
      primitives: [
        {
          type: "parts-map",
          id: "circuit",
          aspect: 1.6,
          step: "$step",
          regions: [
            {
              id: "battery",
              label: "Battery",
              points: [
                [8, 30],
                [24, 30],
                [24, 70],
                [8, 70],
              ],
              stage: 0,
            },
            {
              id: "switch",
              label: "Switch",
              points: [
                [40, 8],
                [60, 8],
                [60, 20],
                [40, 20],
              ],
              stage: 1,
            },
            {
              id: "bulb",
              label: "Bulb",
              kind: "ellipse",
              center: [84, 50],
              radii: [9, 12],
              stage: 2,
            },
            {
              id: "wire",
              label: "Return wire",
              points: [
                [30, 86],
                [70, 86],
                [70, 92],
                [30, 92],
              ],
              tone: "muted",
              stage: 3,
            },
          ],
          flows: [
            { from: "battery", to: "switch", label: "current", stage: 1 },
            { from: "switch", to: "bulb", stage: 2 },
            { from: "bulb", to: "wire", stage: 3 },
          ],
        },
      ],
      interaction: [{ kind: "stepper", label: "Path of the current", sets: "step" }],
      question: {
        text: "If you open the switch, which parts stop carrying current?",
        expects: { kind: "choice_free" },
      },
    },
  },
  {
    representation: "timeline",
    topic: "Making a loaf of bread",
    spec: {
      model: {
        kind: "timeline",
        data: {
          events: [
            { id: "mix", label: "Mix and knead", order: 1, provenance: "general" },
            { id: "rise", label: "First rise", order: 2, provenance: "general" },
            { id: "shape", label: "Shape the loaf", order: 3, provenance: "general" },
            { id: "bake", label: "Bake", order: 4, provenance: "general" },
          ],
        },
        checks: [{ structure: "ordered" }],
      },
      primitives: [
        {
          type: "timeline",
          id: "bread",
          events: [
            { id: "mix", at: "0", label: "Mix and knead" },
            { id: "rise", at: "1", label: "First rise" },
            { id: "shape", at: "2.5", label: "Shape the loaf" },
            { id: "bake", at: "3.5", label: "Bake" },
          ],
        },
      ],
      question: {
        text: "Put these steps in order, from the first to the last.",
        expects: { kind: "order" },
        probe: { order: "events" },
      },
    },
  },
];
