// A figure a composer really wrote (fig-1 of a project on MLIR), as it was saved: version "1", a custom model without a
// domain, a graph-nodes pipeline and callouts at the whole graph. The tests show it, and a version whose callouts name the
// graph's nodes with long notes, on the first call.
export const MLIR_SAVED: Readonly<Record<string, unknown>> = {
  version: "1",
  model: { kind: "custom", params: { step: { init: 0, range: [0, 5], step: 1 } }, checks: [] },
  primitives: [
    {
      type: "graph-nodes",
      id: "mlir",
      layout: "layered",
      step: "$step",
      nodes: [
        { id: "src", label: "Tu modelo (PyTorch): C = A @ B", stage: 0 },
        { id: "torch", label: "Dialecto torch", stage: 1 },
        { id: "linalg", label: "Dialecto linalg", stage: 2 },
        { id: "affine", label: "Dialectos affine / scf", stage: 3 },
        { id: "llvm", label: "Dialecto llvm", stage: 4 },
        { id: "cpu", label: "Código máquina (CPU/GPU)", stage: 5 },
      ],
      edges: [
        { from: "src", to: "torch", label: "importar", stage: 1 },
        { from: "torch", to: "linalg", label: "bajar", stage: 2 },
        { from: "linalg", to: "affine", label: "bajar", stage: 3 },
        { from: "affine", to: "llvm", label: "bajar", stage: 4 },
        { from: "llvm", to: "cpu", label: "traducir", stage: 5 },
      ],
    },
    {
      type: "callouts",
      id: "notes",
      items: [
        { n: 1, target: "mlir", label: "torch", sub: "una sola operación: matmul", reveal: true },
        {
          n: 2,
          target: "mlir",
          label: "linalg",
          sub: "aún una operación, sobre tensores",
          reveal: true,
        },
        {
          n: 3,
          target: "mlir",
          label: "affine / scf",
          sub: "aparecen 3 bucles for anidados",
          reveal: true,
        },
        {
          n: 4,
          target: "mlir",
          label: "llvm",
          sub: "saltos y punteros: casi ensamblador",
          reveal: true,
        },
      ],
    },
  ],
  interaction: [{ kind: "stepper", label: "Escalón", sets: "step" }],
  question: {
    text: "¿En qué caja deja la multiplicación de matrices de ser una sola operación y se convierte en bucles?",
    expects: { kind: "choice_free" },
  },
};

const NODE_NOTES = [
  ["mlir.torch", "una sola operación de alto nivel: matmul sobre tensores de PyTorch tal cual"],
  ["mlir.linalg", "sigue siendo una operación, pero ya genérica sobre tensores y con índices"],
  ["mlir.affine", "aparecen tres bucles for anidados que recorren filas, columnas y la suma"],
  ["mlir.llvm", "saltos, punteros y registros virtuales: casi ensamblador para la máquina"],
] as const;

/** The saved figure with each callout aimed at its node and a 60-90 character note under it. */
export const MLIR_AT_NODES: Readonly<Record<string, unknown>> = {
  ...MLIR_SAVED,
  primitives: [
    (MLIR_SAVED["primitives"] as unknown[])[0],
    {
      type: "callouts",
      id: "notes",
      items: NODE_NOTES.map(([target, sub], k) => ({
        n: k + 1,
        target,
        label: target.slice("mlir.".length),
        sub,
        reveal: true,
      })),
    },
  ],
};
