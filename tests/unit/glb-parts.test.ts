import { describe, expect, it } from "vitest";
import { type ModelPart, modelParts, paintedNodes } from "@/lib/glb-parts";

/** As medidas sem os nós (vistos à parte). */
const measures = (parts: ModelPart[]) => parts.map(({ nodes: _nodes, ...part }) => part);

/** GLB mínimo: cabeçalho + bloco JSON (alinhado a 4 bytes com espaços). */
function glb(json: unknown) {
  let text = JSON.stringify(json);
  while (text.length % 4 !== 0) text += " ";
  const body = new TextEncoder().encode(text);
  const bytes = new Uint8Array(20 + body.length);
  const view = new DataView(bytes.buffer);
  bytes.set(new TextEncoder().encode("glTF"), 0);
  view.setUint32(4, 2, true);
  view.setUint32(8, bytes.length, true);
  view.setUint32(12, body.length, true);
  view.setUint32(16, 0x4e4f534a, true);
  bytes.set(body, 20);
  return bytes;
}

type Node = {
  name?: string;
  mesh?: number;
  children?: number[];
  matrix?: number[];
  translation?: number[];
  rotation?: number[];
  scale?: number[];
};

/**
 * Monta um documento: cada caixa [x, y, z] (metros, centrada na origem) é uma malha;
 * os nós referem-se às malhas pelo índice da caixa.
 */
function model(
  nodes: Node[],
  boxes: [number, number, number][],
  roots = [0],
  materials: { name?: string }[] = [],
) {
  return glb({
    materials,
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: roots }],
    nodes,
    meshes: boxes.map((_, i) => ({ primitives: [{ attributes: { POSITION: i } }] })),
    accessors: boxes.map(([x, y, z]) => ({
      min: [-x / 2, -y / 2, -z / 2],
      max: [x / 2, y / 2, z / 2],
    })),
  });
}

const at = (x: number, y = 0, z = 0) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];

/** Portão pequeno como o do TopSolid: montagem com peças, cada peça com uma «Forma». */
function gate(materials: { name?: string }[] = []) {
  const nodes: Node[] = [{ name: "Montagem", children: [] }];
  const boxes: [number, number, number][] = [
    [0.05, 1.4, 0.05], // 0 montante de tubo 50
    [0.03, 0.68, 0.03], // 1 barra de tubo 30
    [1.6, 0.55, 0.002], // 2 chapa de 2 mm
    [0.03, 0.05, 0.004], // 3 patilha
    [0.061, 0.24, 0.022], // 4 corpo da fechadura
  ];
  const part = (name: string, mesh: number, x: number) => {
    const shape = nodes.push({ name: "Forma 1", mesh }) - 1;
    const id = nodes.push({ name, matrix: at(x), children: [shape] }) - 1;
    nodes[0]!.children!.push(id);
    return id;
  };
  part("Tubo Quadrado - 50 × 1.5 <10>", 0, 0);
  part("Tubo Quadrado - 50 × 1.5 <11>", 0, 1.7);
  for (let i = 0; i < 12; i++) part(`Tubo Quadrado - 30 × 1.5 <${20 + i}>`, 1, 0.1 + i * 0.133);
  part("Parte <40>", 2, 0.85);
  part("Parte <41>", 3, 0.2);
  part("Parte <42>", 3, 0.4);
  // Fechadura: componente com nome que só tem uma peça por baixo.
  const body = nodes.push({ name: "Peça 1 <172>", children: [] }) - 1;
  nodes[body]!.children!.push(nodes.push({ name: "Forma 4", mesh: 4 }) - 1);
  nodes[0]!.children!.push(nodes.push({ name: "485ER-726x35 <364>", children: [body] }) - 1);
  return model(nodes, boxes, [0], materials);
}

describe("modelParts", () => {
  it("lista perfis, chapas e peças, agrupados pelo nome do TopSolid", () => {
    const result = modelParts(gate())!;
    expect(measures(result.parts)).toEqual([
      {
        name: "Tubo Quadrado - 30 × 1.5",
        kind: "profile",
        count: 12,
        min: 0.68,
        max: 0.68,
        total: 8.16,
      },
      {
        name: "Tubo Quadrado - 50 × 1.5",
        kind: "profile",
        count: 2,
        min: 1.4,
        max: 1.4,
        total: 2.8,
      },
      {
        name: "Parte",
        kind: "sheet",
        count: 1,
        min: 0.88,
        max: 0.88,
        total: 0.88,
        thickness: 0.002,
        sheet: [1.6, 0.55],
      },
      { name: "485ER-726x35", kind: "piece", count: 1, min: 0, max: 0, total: 0 },
      { name: "Parte", kind: "small", count: 2, min: 0, max: 0, total: 0 },
    ]);
  });

  it("dá o tamanho do conjunto (largura em X, altura em Y)", () => {
    // Do montante em 0 (e da fechadura, 61 mm centrada em 0) ao montante em 1,7.
    expect(modelParts(gate())!.size).toEqual({ width: 1.7555, height: 1.4, depth: 0.05 });
  });

  it("mede cada peça no seu referencial: uma barra rodada continua com o seu comprimento", () => {
    const s = Math.SQRT1_2; // 90° em Z e 45° em Z
    const doc = model(
      [
        { name: "Montagem", children: [1, 3] },
        { name: "Tubo Quadrado - 30 × 1.5 <1>", rotation: [0, 0, s, s], children: [2] },
        { name: "Forma 1", mesh: 0 },
        {
          name: "Tubo Quadrado - 30 × 1.5 <2>",
          rotation: [0, 0, Math.sin(Math.PI / 8), Math.cos(Math.PI / 8)],
          children: [4],
        },
        { name: "Forma 1", mesh: 0 },
      ],
      [[0.03, 1, 0.03]],
    );
    expect(measures(modelParts(doc)!.parts)).toEqual([
      { name: "Tubo Quadrado - 30 × 1.5", kind: "profile", count: 2, min: 1, max: 1, total: 2 },
    ]);
  });

  it("aplica a escala de cima (modelo desenhado em milímetros com escala 0,001)", () => {
    const doc = model(
      [
        { name: "Montagem", scale: [0.001, 0.001, 0.001], children: [1] },
        { name: "Tubo Quadrado - 50 × 1.5 <1>", children: [2] },
        { name: "Forma 1", mesh: 0 },
      ],
      [[50, 2000, 50]],
    );
    const result = modelParts(doc)!;
    expect(result.parts[0]).toMatchObject({ kind: "profile", count: 1, total: 2 });
    expect(result.size).toEqual({ width: 0.05, height: 2, depth: 0.05 });
  });

  it("um componente com várias peças mostra as peças, não o componente", () => {
    const doc = model(
      [
        { name: "Conjunto", children: [1] },
        { name: "Portão <5>", children: [2, 4] },
        { name: "Tubo Quadrado - 50 × 1.5 <6>", children: [3] },
        { name: "Forma 1", mesh: 0 },
        { name: "Tubo Quadrado - 30 × 1.5 <7>", children: [5] },
        { name: "Forma 1", mesh: 1 },
      ],
      [
        [0.05, 1.5, 0.05],
        [0.03, 0.7, 0.03],
      ],
    );
    expect(modelParts(doc)!.parts.map((part) => part.name)).toEqual([
      "Tubo Quadrado - 50 × 1.5",
      "Tubo Quadrado - 30 × 1.5",
    ]);
  });

  it("pontas de tubo curtas contam como perfil; uma caixa achatada não", () => {
    const doc = model(
      [
        { name: "Montagem", children: [1, 3] },
        { name: "Tubo Quadrado - 30 × 1.5 <1>", children: [2] },
        { name: "Forma 1", mesh: 0 },
        { name: "Fechadura <2>", children: [4] },
        { name: "Forma 1", mesh: 1 },
      ],
      [
        [0.03, 0.103, 0.03],
        [0.061, 0.24, 0.022],
      ],
    );
    expect(modelParts(doc)!.parts.map((part) => [part.name, part.kind])).toEqual([
      ["Tubo Quadrado - 30 × 1.5", "profile"],
      ["Fechadura", "piece"],
    ]);
  });

  it("sem os nomes do TopSolid, cada nó com geometria é uma peça", () => {
    const doc = model(
      [{ name: "raiz", children: [1, 2] }, { name: "travessa", mesh: 0 }, { mesh: 0 }],
      [[2, 0.05, 0.05]],
    );
    expect(measures(modelParts(doc)!.parts)).toEqual([
      { name: "Peça sem nome", kind: "profile", count: 1, min: 2, max: 2, total: 2 },
      { name: "travessa", kind: "profile", count: 1, min: 2, max: 2, total: 2 },
    ]);
  });

  it("devolve null quando o ficheiro não é um GLB", () => {
    expect(modelParts(new TextEncoder().encode("isto não é um GLB nenhum"))).toBeNull();
  });
});

describe("peças que levam a cor", () => {
  // Nós do portão de teste: cada peça é o nó a seguir à sua «Forma».
  const tubes50 = [2, 4];
  const bars = Array.from({ length: 12 }, (_, i) => 6 + 2 * i);
  const sheet = 30;
  const lock = 35; // «Peça 1 <172>», dentro da fechadura

  it("cada grupo guarda os nós onde começam as suas peças", () => {
    const parts = modelParts(gate())!.parts;
    const nodes = Object.fromEntries(
      parts.map((part) => [`${part.kind}|${part.name}`, part.nodes]),
    );
    expect(nodes).toEqual({
      "profile|Tubo Quadrado - 50 × 1.5": tubes50,
      "profile|Tubo Quadrado - 30 × 1.5": bars,
      "sheet|Parte": [sheet],
      "piece|485ER-726x35": [lock],
      "small|Parte": [32, 34],
    });
  });

  it("por omissão, os perfis e as chapas", () => {
    const model = modelParts(gate())!;
    expect(model.finishMaterial).toBe(false);
    expect(paintedNodes(model, null)).toEqual([...tubes50, ...bars, sheet].sort((a, b) => a - b));
  });

  it("as escolhas do Bruno ganham à regra", () => {
    const model = modelParts(gate())!;
    const nodes = paintedNodes(model, { "sheet|Parte": false, "piece|485ER-726x35": true });
    expect(nodes).not.toContain(sheet);
    expect(nodes).toContain(lock);
    expect(nodes).not.toContain(32); // a «Parte» pequena é outro grupo
  });

  it("com o material «acabamento», as peças começam sem cor", () => {
    const model = modelParts(gate([{ name: "acabamento" }]))!;
    expect(model.finishMaterial).toBe(true);
    expect(paintedNodes(model, null)).toEqual([]);
    expect(paintedNodes(model, { "profile|Tubo Quadrado - 50 × 1.5": true })).toEqual(tubes50);
  });
});
