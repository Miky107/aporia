// Complete, validated SceneSpecs the guide shows for the representations drawn on axes, in a canvas or in 3D: one per
// representation, on generic topics. examples.test.ts runs each through the same gate aporia_show uses.
import type { GuideExample } from "./examples.js";

export const PLOT_EXAMPLES: readonly GuideExample[] = [
  {
    representation: "graph",
    topic: "A cup of coffee cooling down",
    spec: {
      model: {
        kind: "function",
        expr: "20 + 70 * exp(-$k * x)",
        domain: [0, 60],
        params: { k: { init: 0.05, range: [0.01, 0.2], step: 0.01 } },
        derived: { later: "20 + 70 * exp(-$k * 30)" },
        checks: [{ at: { x: 0 }, expect: { y: 90 }, tol: 1e-6 }],
      },
      primitives: [
        {
          type: "axes",
          id: "ax",
          x: { range: [0, 60], label: "time (min)" },
          y: { range: [0, 100], label: "temperature (°C)" },
        },
        { type: "curve", id: "f", of: "model", on: "ax" },
        {
          type: "label-readout",
          id: "later",
          value: "$later",
          label: "after 30 min",
          unit: "°C",
          corner: "top-right",
          revealAfter: "prediction",
        },
      ],
      interaction: [{ kind: "slider", label: "Cooling rate", sets: "k" }],
      question: {
        text: "If the cup loses heat twice as fast, what happens to its temperature after 30 minutes?",
        expects: { kind: "direction" },
        probe: { readout: "later", param: "k", from: 0.05, to: 0.1 },
      },
    },
  },
  {
    representation: "geometry",
    topic: "The area of a circle as its radius grows",
    spec: {
      model: {
        kind: "custom",
        params: { r: { init: 1, range: [0.5, 1.8], step: 0.1 } },
        derived: { area: "pi * $r^2" },
        checks: [{ invariant: "$area > 0" }],
      },
      primitives: [
        {
          type: "axes",
          id: "ax",
          x: { range: [-3.2, 3.2], label: "x" },
          y: { range: [-2, 2], label: "y" },
        },
        {
          type: "shape",
          id: "disc",
          on: "ax",
          kind: "circle",
          center: [0, 0],
          radius: "$r",
          fill: true,
          tone: "accent",
        },
        {
          type: "label-readout",
          id: "area",
          value: "$area",
          label: "area",
          corner: "top-right",
          revealAfter: "prediction",
        },
      ],
      interaction: [{ kind: "slider", label: "Radius", sets: "r" }],
      question: {
        text: "If the radius doubles, how many times larger is the area?",
        expects: { kind: "value" },
        probe: { readout: "area", param: "r", from: 0.8, to: 1.6 },
      },
    },
  },
  {
    representation: "simulation",
    topic: "A ball thrown straight up",
    spec: {
      model: {
        kind: "simulation",
        expr: "12 * x - 4.9 * x^2",
        domain: [0, 2.4],
        params: { t: { init: 0, range: [0, 2.4], step: 0.05 } },
        simulation: {
          state: { y: 0, v: 12 },
          step: { y: "v", v: "-9.8" },
          integrator: "rk4",
          dt: 0.01,
          horizon: 2.4,
          observe: ["y", "v"],
        },
        checks: [{ at: { x: 0 }, expect: { y: 0 }, tol: 1e-9 }],
      },
      primitives: [
        {
          type: "axes",
          id: "ax",
          x: { range: [0, 2.4], label: "time (s)" },
          y: { range: [0, 8], label: "height (m)" },
        },
        { type: "curve", id: "f", of: "model", on: "ax" },
        {
          type: "label-readout",
          id: "speed",
          value: "sim.v",
          label: "speed",
          unit: "m/s",
          corner: "top-right",
        },
      ],
      interaction: [{ kind: "play", label: "Time", sets: "t" }],
    },
  },
  {
    representation: "space",
    topic: "A carbon dioxide molecule",
    spec: {
      primitives: [
        {
          type: "space3d",
          id: "co2",
          axes: false,
          grid: false,
          pick: true,
          camera: { fov: 40, orbit: true, position: [0, 2, 5], target: [0, 0, 0] },
          objects: [
            {
              id: "c",
              shape: "sphere",
              radius: 0.5,
              position: [0, 0, 0],
              material: "ink",
              label: "C",
            },
            {
              id: "o1",
              shape: "sphere",
              radius: 0.45,
              position: [1.2, 0, 0],
              material: "accent",
              label: "O",
            },
            {
              id: "o2",
              shape: "sphere",
              radius: 0.45,
              position: [-1.2, 0, 0],
              material: "accent",
              label: "O",
            },
          ],
        },
      ],
    },
  },
  {
    representation: "sandbox",
    topic: "A bouncing ball that loses height",
    spec: {
      model: {
        kind: "custom",
        params: { e: { init: 0.7, range: [0.3, 0.95], step: 0.05 } },
        derived: { third: "2 * $e^6" },
        checks: [{ invariant: "$third > 0" }],
      },
      primitives: [
        {
          type: "sandbox",
          id: "ball",
          aspect: 1.5,
          libs: [],
          code:
            "export default function setup(ctx) { const c = document.createElement('canvas'); ctx.root.append(c); " +
            "ctx.onParams((p) => ctx.setReadout('third', 2 * Math.pow(p.e, 6))); }",
          readouts: [{ key: "third", label: "Height after 3 bounces", unit: "m" }],
          fallback:
            "A ball dropped from 2 m bounces; each bounce keeps a fixed fraction of its speed.",
        },
        {
          type: "label-readout",
          id: "h3",
          value: "$third",
          label: "After 3 bounces",
          unit: "m",
          corner: "top-left",
        },
      ],
      interaction: [{ kind: "slider", label: "Bounciness", sets: "e" }],
    },
  },
];
