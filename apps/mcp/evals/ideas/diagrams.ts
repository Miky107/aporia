import { graph, model, param, processCase, question, type IdeaCase } from "./common.js";
export const DIAGRAMS: IdeaCase[] = [
  processCase(
    { id: "attention-flow", title: "Atención: de consulta a mezcla", source: "idea/about.md" },
    ["Consulta Q", "Claves K", "Productos Q·K", "Escala", "Softmax", "Valores V", "Mezcla"],
    [
      [0, 2],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 6],
      [5, 6],
    ],
  ),
  {
    id: "causal",
    title: "Causalidad: el confusor importa",
    source: "idea/client.md",
    representation: "structure",
    spec: {
      model: model(),
      primitives: [
        graph(
          "causes",
          ["Contexto Z", "Exposición X", "Resultado Y", "Medición"],
          [
            [0, 1],
            [0, 2],
            [1, 2],
            [2, 3],
          ],
          false,
        ),
      ],
      question: question("¿Qué camino puede crear una asociación sin que X cause Y?"),
    },
  },
  {
    id: "parse-tree",
    title: "Dragon Book: estructura de a + b × c",
    source: "idea/3-cases.md",
    representation: "structure",
    after: { depth: 3 },
    spec: {
      model: model({ depth: param(1, 1, 3, 1) }),
      primitives: [
        {
          type: "tree",
          id: "parse",
          root: "sum",
          collapsedBelow: "$depth",
          nodes: [
            { id: "sum", label: "+" },
            { id: "a", label: "a", parent: "sum" },
            { id: "mul", label: "×", parent: "sum" },
            { id: "b", label: "b", parent: "mul" },
            { id: "c", label: "c", parent: "mul" },
          ],
        },
      ],
      interaction: [{ kind: "stepper", sets: "depth", label: "Profundidad", values: [1, 2, 3] }],
      question: question("¿Qué operación agrupa b y c?"),
    },
  },
  {
    id: "lexer",
    title: "Dragon Book: reconocer un identificador",
    source: "idea/3-cases.md",
    representation: "structure",
    spec: {
      model: model(),
      primitives: [
        {
          type: "state-machine",
          id: "lexer",
          current: "start",
          input: "",
          states: [
            { id: "start", label: "Inicio" },
            { id: "word", label: "Identificador", accepting: true },
            { id: "stop", label: "Fin" },
          ],
          transitions: [
            { from: "start", to: "word", on: "letra" },
            { from: "word", to: "word", on: "letra / dígito" },
            { from: "word", to: "stop", on: "separador" },
          ],
        },
      ],
      question: question("¿Dónde termina el identificador antes de consumir el separador?"),
    },
  },
  {
    id: "capital",
    title: "El capital: una tesis y sus objeciones",
    source: "idea/3-cases.md",
    representation: "structure",
    spec: {
      model: model(),
      primitives: [
        {
          type: "argument-map",
          id: "argument",
          claim: { id: "claim", text: "El valor de cambio expresa trabajo socialmente necesario" },
          grounds: [
            { id: "ground", text: "Las mercancías se intercambian en proporciones distintas" },
          ],
          warrants: [
            {
              id: "warrant",
              text: "Una medida común hace comparables las mercancías",
              links: ["ground", "claim"],
            },
          ],
          rebuttals: [
            { id: "objection", text: "¿Y un bien escaso que nadie produjo?", against: "claim" },
          ],
        },
      ],
      question: question(
        "¿Qué premisa discutirías? Es un esquema de lectura, no una cita de Marx.",
      ),
    },
  },
  processCase(
    { id: "literature", title: "NeurIPS: mapa de evidencia y vacíos", source: "idea/time.md" },
    ["Pregunta", "Método A", "Método B", "Dataset", "Comparación", "Vacío"],
    [
      [0, 1],
      [0, 2],
      [1, 4],
      [2, 4],
      [3, 4],
      [4, 5],
    ],
  ),
  processCase(
    { id: "lawyer", title: "Abogacía: hecho, regla y objeción", source: "idea/client.md" },
    [
      "Hecho: firma ausente",
      "Regla: firma requerida",
      "Interpretación provisional",
      "Evidencia del acuerdo",
      "Objeción: autorización verbal",
    ],
    [
      [0, 2],
      [1, 2],
      [2, 3],
      [4, 3],
    ],
  ),
];
