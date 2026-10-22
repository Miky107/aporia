import { object as o, spatial, type IdeaCase, type Json } from "./common.js";
const docking: Json[] = Array.from({ length: 10 }, (_, i) => {
  const angle = (i * Math.PI * 2) / 10;
  return o(`site${String(i)}`, "sphere", "tissue", {
    radius: 0.32,
    position: [Math.cos(angle) * 1.6, Math.sin(angle) * 1.3, 0],
    segments: 16,
    label: "Pared del bolsillo",
  });
});
docking.push(
  o("ligand", "molecule", "accent", {
    position: ["$shift", 0, 0.35],
    label: "Ligando esquemático",
    atoms: [
      { el: "C", pos: [-0.4, 0, 0] },
      { el: "C", pos: [0.3, 0, 0] },
      { el: "O", pos: [0.65, 0.6, 0] },
      { el: "N", pos: [-0.6, -0.5, 0] },
    ],
    bonds: [
      [0, 1, 1],
      [1, 2, 1],
      [0, 3, 1],
    ],
  }),
);
docking.push(
  o("caption", "label", "ink", { position: [0, 2.1, 0], text: "Bolsillo + ligando · esquema" }),
);
const deckXs = Array.from({ length: 17 }, (_, i) => -4 + i / 2);
const deckTop = (x: number): string => `-$load*${String(0.12 * (1 - (x / 4) ** 2))}`;
const cableHeight = (x: number): number =>
  Math.abs(x) <= 2.4 ? 0.35 + 1.95 * (x / 2.4) ** 2 : 0.1 + (2.2 * (4 - Math.abs(x))) / 1.6;
const bridge: Json[] = [
  o("deck", "extrude", "metal", {
    outline: [
      ...deckXs.map((x) => [x, deckTop(x)]),
      ...deckXs.toReversed().map((x) => [x, `${deckTop(x)}-0.18`]),
    ],
    depth: 1.1,
    position: [0, 0, -0.55],
    label: "Tablero",
  }),
];
for (const x of [-2.4, 2.4]) {
  for (const z of [-0.55, 0.55])
    bridge.push(
      o(`tower${String(bridge.length)}`, "box", "concrete", {
        size: [0.22, 2.8, 0.22],
        position: [x, 1.1, z],
        label: "Torre",
      }),
    );
  bridge.push(
    o(`cross${String(bridge.length)}`, "box", "concrete", {
      size: [0.32, 0.18, 1.5],
      position: [x, 2.3, 0],
      label: "Travesaño",
    }),
  );
}
for (const z of [-0.55, 0.55]) {
  const path = [-4, -3.5, -3, -2.4, -2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2, 2.4, 3, 3.5, 4].map(
    (x) => [x, cableHeight(x), z],
  );
  bridge.push(
    o(`cable${String(bridge.length)}`, "tube", "steel", {
      path,
      radius: 0.035,
      label: "Cable principal",
    }),
  );
  for (let i = -3; i <= 3; i++)
    bridge.push(
      o(`hanger${String(bridge.length)}`, "tube", "metal", {
        radius: 0.018,
        path: [
          [i, deckTop(i), z],
          [i, cableHeight(i), z],
        ],
        label: "Péndola",
      }),
    );
}
bridge.push(
  o("weight", "box", "accent", {
    position: [0, "0.35-$load*0.12", 0],
    size: [0.7, 0.7, 0.7],
    label: "Carga ilustrativa",
  }),
);
const crystal: Json[] = [];
for (let index = 0; index < 27; index++) {
  const x = Math.floor(index / 9),
    y = Math.floor(index / 3) % 3,
    z = index % 3;
  crystal.push(
    o(`atom${String(crystal.length)}`, "sphere", (x + y + z) % 2 === 0 ? "accent" : "bone", {
      radius: 0.15,
      segments: 12,
      position: [`${String(x)}*(1+$spacing)`, y, z],
      label: "Sitio de red",
    }),
  );
  if (x < 2)
    crystal.push(
      o(`bond${String(crystal.length)}`, "line", "muted", {
        path: [
          [`${String(x)}*(1+$spacing)`, y, z],
          [`${String(x + 1)}*(1+$spacing)`, y, z],
        ],
        label: "Dirección de expansión",
      }),
    );
}
crystal.push(
  o("subject", "sphere", "tension", {
    radius: 0.2,
    position: ["2*(1+$spacing)", 1, 1],
    label: "Sitio desplazable",
  }),
);
const machine: Json[] = [
  o("base", "box", "concrete", { size: [4, 0.22, 1.8], position: [0, -0.85, 0], label: "Bancada" }),
  o("housing", "cylinder", "ghost", {
    radius: 0.65,
    height: 2.6,
    rotation: [0, 0, Math.PI / 2],
    label: "Cilindro transparente",
  }),
  o("cap", "cylinder", "metal", {
    radius: 0.72,
    height: 0.18,
    position: [-1.3, 0, 0],
    rotation: [0, 0, Math.PI / 2],
    label: "Tapa",
  }),
  o("piston", "cylinder", "accent", {
    radius: 0.59,
    height: 0.3,
    position: ["$stroke-0.9", 0, 0],
    rotation: [0, 0, Math.PI / 2],
    label: "Pistón",
  }),
  o("rod", "cylinder", "steel", {
    radius: 0.12,
    height: 2.4,
    position: ["$stroke+0.3", 0, 0],
    rotation: [0, 0, Math.PI / 2],
    label: "Vástago",
  }),
  o("guide", "torus", "metal", {
    radius: 0.19,
    tube: 0.07,
    position: [1.35, 0, 0],
    rotation: [0, Math.PI / 2, 0],
    label: "Guía",
  }),
  o("foot-a", "box", "metal", { size: [0.2, 0.5, 0.9], position: [-1, -0.5, 0], label: "Soporte" }),
  o("foot-b", "box", "metal", { size: [0.2, 0.5, 0.9], position: [1, -0.5, 0], label: "Soporte" }),
];
export const SPATIAL: IdeaCase[] = [
  spatial(
    { id: "docking", title: "Docking: encaje espacial esquemático", source: "idea/client.md" },
    docking,
    {
      parameter: "shift",
      init: 0,
      max: 1.6,
      capture: "ligand",
      label: "Posición del ligando (u.a.)",
    },
  ),
  spatial(
    { id: "bridge", title: "Puente: estructura y carga ilustrativa", source: "idea/time.md" },
    bridge,
    { parameter: "load", init: 0, max: 2, capture: "weight", label: "Carga (u.a.)" },
  ),
  spatial(
    { id: "crystal", title: "Fotónica: una red que se expande", source: "idea/about.md" },
    crystal,
    { parameter: "spacing", init: 0, max: 0.6, capture: "subject", label: "Expansión relativa" },
  ),
  spatial(
    { id: "actuator", title: "Actuador: pistón y vástago solidarios", source: "idea/time.md" },
    machine,
    {
      parameter: "stroke",
      init: 0,
      max: 1.5,
      capture: "rod",
      label: "Recorrido del pistón (u.a.)",
    },
  ),
];
