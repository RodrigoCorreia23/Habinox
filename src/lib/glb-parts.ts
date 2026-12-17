/**
 * Lista de peças de um modelo GLB (exportado do TopSolid): que peças tem, quantas e
 * quanto medem, no tamanho em que o modelo foi desenhado. Serve ao Bruno de ponto de
 * partida para escrever os materiais do produto; não mexe em preços. Puro.
 *
 * Não descodifica a geometria: o glTF obriga cada accessor de posições a trazer os
 * limites (min/max), e a caixa de cada peça sai desses limites, levados para o
 * espaço do modelo pelas transformações dos nós. Unidades do glTF: metros, Y para cima.
 *
 * Peça = nó com o nome do TopSolid («Tubo Quadrado - 50 × 1.5 <317>») sem outra peça
 * por baixo; o que estiver por baixo (formas, sub-peças sem nome) conta nela. Se a
 * peça for a única de um componente com nome (a fechadura «485ER <364>» com a sua
 * «Peça 1»), fica com o nome do componente. Num ficheiro sem esses nomes, cada nó com
 * geometria é uma peça. Cada peça mede-se no seu próprio referencial: uma barra
 * rodada na diagonal continua a medir o comprimento dela.
 *
 * Cor no 3D: o exportador do TopSolid não leva os acabamentos nem os nomes dos
 * materiais, por isso a cor escolhida pelo cliente vai para as peças: por omissão os
 * perfis e as chapas, e o Bruno corrige na coluna «Leva a cor» (`paintedNodes`). Se
 * o ficheiro tiver o material «acabamento», é ele que decide e as peças começam sem cor.
 */
import { GLB_FINISH_MATERIAL, readGlbJson } from "./glb";

export type PartKind = "profile" | "sheet" | "piece" | "small";

export interface ModelPart {
  name: string;
  kind: PartKind;
  count: number;
  /** Perfil: comprimento de cada (m). Chapa: área de cada (m²). Outras: 0. */
  min: number;
  max: number;
  /** Soma: metros (perfil) ou m² (chapa). */
  total: number;
  /** Chapa: espessura (m). */
  thickness?: number;
  /** Chapa com todas iguais: os dois lados (m). */
  sheet?: [number, number];
  /** Nós do glTF onde começa cada peça do grupo (o visualizador pinta-os). */
  nodes: number[];
}

export interface ModelParts {
  /** Caixa do conjunto: largura (X), altura (Y) e profundidade (Z), em metros. */
  size: { width: number; height: number; depth: number };
  parts: ModelPart[];
  /** O ficheiro tem o material «acabamento» (então é ele que leva a cor). */
  finishMaterial: boolean;
}

/**
 * O que se guarda do modelo no envio (products.model_info). Subir a versão quando a
 * leitura mudar: os modelos guardados com outra versão leem-se de novo.
 */
export const MODEL_INFO_VERSION = 2;
export interface ModelInfo {
  version: number;
  warnings: string[];
  /** Null quando o ficheiro não se leu (ex.: GLB com compressão que não lemos). */
  parts: ModelParts | null;
}

/** Abaixo disto (maior lado), conta-se só a quantidade: patilhas, abas, parafusos. */
const SMALL = 0.1;
/** Chapa: espessura até 6 mm e o lado menor a partir de 10 cm. */
const SHEET_THICKNESS = 0.006;
/**
 * Perfil: pelo menos 5 vezes mais comprido do que largo; ou 3 vezes, com secção quase
 * quadrada ou redonda (uma ponta de tubo 30 × 30 com 103 mm). Uma fechadura de
 * 22 × 61 × 240 mm não é perfil.
 */
const PROFILE_RATIO = 5;
const SHORT_PROFILE_RATIO = 3;

type Mat = number[]; // 4×4 em coluna (como o glTF)
type Box = { min: [number, number, number]; max: [number, number, number] };

interface GltfNode {
  name?: string;
  mesh?: number;
  children?: number[];
  matrix?: number[];
  translation?: number[];
  rotation?: number[];
  scale?: number[];
}
interface GltfDoc {
  scene?: number;
  scenes?: { nodes?: number[] }[];
  nodes?: GltfNode[];
  meshes?: { primitives?: { attributes?: { POSITION?: number } }[] }[];
  accessors?: { min?: number[]; max?: number[] }[];
  materials?: { name?: string }[];
}

const IDENTITY: Mat = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const PART_NAME = /^(.*\S)\s*<\d+>$/;

function multiply(a: Mat, b: Mat): Mat {
  const out = new Array<number>(16).fill(0);
  for (let col = 0; col < 4; col++)
    for (let row = 0; row < 4; row++)
      for (let k = 0; k < 4; k++) out[col * 4 + row]! += a[k * 4 + row]! * b[col * 4 + k]!;
  return out;
}

function localMatrix(node: GltfNode): Mat {
  if (Array.isArray(node.matrix) && node.matrix.length === 16) return node.matrix;
  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  const [qx, qy, qz, qw] = [x ?? 0, y ?? 0, z ?? 0, w ?? 1];
  // Rotação do quaternião × escala, em coluna.
  return [
    (1 - 2 * (qy * qy + qz * qz)) * (sx ?? 1),
    2 * (qx * qy + qz * qw) * (sx ?? 1),
    2 * (qx * qz - qy * qw) * (sx ?? 1),
    0,
    2 * (qx * qy - qz * qw) * (sy ?? 1),
    (1 - 2 * (qx * qx + qz * qz)) * (sy ?? 1),
    2 * (qy * qz + qx * qw) * (sy ?? 1),
    0,
    2 * (qx * qz + qy * qw) * (sz ?? 1),
    2 * (qy * qz - qx * qw) * (sz ?? 1),
    (1 - 2 * (qx * qx + qy * qy)) * (sz ?? 1),
    0,
    tx ?? 0,
    ty ?? 0,
    tz ?? 0,
    1,
  ];
}

function emptyBox(): Box {
  return { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
}

function grow(box: Box, other: Box) {
  for (let i = 0; i < 3; i++) {
    box.min[i] = Math.min(box.min[i]!, other.min[i]!);
    box.max[i] = Math.max(box.max[i]!, other.max[i]!);
  }
}

/** Caixa local levada para o espaço do modelo (os 8 cantos). */
function transformBox(m: Mat, min: number[], max: number[]): Box {
  const out = emptyBox();
  for (const x of [min[0]!, max[0]!])
    for (const y of [min[1]!, max[1]!])
      for (const z of [min[2]!, max[2]!]) {
        const p = [0, 1, 2].map((r) => m[r]! * x + m[4 + r]! * y + m[8 + r]! * z + m[12 + r]!);
        grow(out, { min: p as Box["min"], max: p as Box["max"] });
      }
  return out;
}

const isEmpty = (box: Box) => !Number.isFinite(box.min[0]);
const round = (value: number, digits = 4) => Math.round(value * 10 ** digits) / 10 ** digits;

function classify(box: Box): { kind: PartKind; size: number; dims: number[] } {
  const dims = [0, 1, 2].map((i) => box.max[i]! - box.min[i]!).sort((a, b) => a - b);
  const [thin, mid, long] = dims as [number, number, number];
  if (long < SMALL) return { kind: "small", size: 0, dims };
  if (thin <= SHEET_THICKNESS && mid >= SMALL) return { kind: "sheet", size: mid * long, dims };
  if (long >= PROFILE_RATIO * mid || (long >= SHORT_PROFILE_RATIO * mid && thin >= mid / 2))
    return { kind: "profile", size: long, dims };
  return { kind: "piece", size: 0, dims };
}

const ORDER: Record<PartKind, number> = { profile: 0, sheet: 1, piece: 2, small: 3 };

/** Lista de peças do modelo; null se o ficheiro não se ler. */
export function modelParts(bytes: Uint8Array): ModelParts | null {
  const json = readGlbJson(bytes) as GltfDoc | null;
  if (!json) return null;
  const nodes = json.nodes ?? [];
  const meshes = json.meshes ?? [];
  const accessors = json.accessors ?? [];
  const roots = json.scenes?.[json.scene ?? 0]?.nodes ?? [];
  const named = (i: number) => PART_NAME.test(nodes[i]?.name ?? "");

  // Há alguma peça com nome do TopSolid por baixo deste nó?
  const hasNamedBelow = new Map<number, boolean>();
  const namedBelow = (i: number, seen = new Set<number>()): boolean => {
    if (hasNamedBelow.has(i)) return hasNamedBelow.get(i)!;
    if (seen.has(i)) return false;
    seen.add(i);
    const result = (nodes[i]?.children ?? []).some((c) => named(c) || namedBelow(c, seen));
    hasNamedBelow.set(i, result);
    return result;
  };
  const anyNamed = nodes.some((_, i) => named(i));

  // Quantas peças (folhas com nome) há por baixo de cada nó com nome.
  const leaves = new Map<number, number>();
  const countLeaves = (i: number, depth = 0): number => {
    if (leaves.has(i)) return leaves.get(i)!;
    if (depth > 64) return 0;
    const below = (nodes[i]?.children ?? []).reduce((n, c) => n + countLeaves(c, depth + 1), 0);
    const result = named(i) && below === 0 ? 1 : below;
    leaves.set(i, result);
    return result;
  };
  for (const root of roots) countLeaves(root);

  const scene = emptyBox();
  const found: { name: string; box: Box; node: number }[] = [];
  const open = new Map<number, { name: string; box: Box; node: number }>();

  // `outer` = o componente com nome mais acima que só tem esta peça (dá-lhe o nome).
  const walk = (
    i: number,
    parent: Mat,
    owner: number | null,
    local: Mat,
    outer: number | null,
    depth: number,
  ) => {
    const node = nodes[i];
    if (!node || depth > 64) return;
    const own = localMatrix(node);
    const world = multiply(parent, own);
    let current = owner;
    let inPart = owner === null ? IDENTITY : multiply(local, own);
    const single = named(i) && leaves.get(i) === 1 ? (outer ?? i) : null;
    // Começa uma peça: nome do TopSolid sem outra peça por baixo; ou, sem nomes, o nó com geometria.
    if (owner === null && (anyNamed ? named(i) && !namedBelow(i) : node.mesh !== undefined)) {
      current = i;
      const label = nodes[anyNamed ? (single ?? i) : i]!.name ?? "";
      const name = anyNamed ? PART_NAME.exec(label)![1]! : label || "Peça sem nome";
      // Medidas no referencial da peça, com a escala que traz de cima.
      const scale = [0, 4, 8].map((c) => Math.hypot(world[c]!, world[c + 1]!, world[c + 2]!));
      inPart = [scale[0]!, 0, 0, 0, 0, scale[1]!, 0, 0, 0, 0, scale[2]!, 0, 0, 0, 0, 1];
      open.set(i, { name, box: emptyBox(), node: i });
    }
    if (node.mesh !== undefined) {
      for (const primitive of meshes[node.mesh]?.primitives ?? []) {
        const accessor = accessors[primitive.attributes?.POSITION ?? -1];
        if (!accessor?.min || !accessor.max) continue;
        grow(scene, transformBox(world, accessor.min, accessor.max));
        if (current !== null)
          grow(open.get(current)!.box, transformBox(inPart, accessor.min, accessor.max));
      }
    }
    for (const child of node.children ?? []) walk(child, world, current, inPart, single, depth + 1);
    if (current === i && owner === null) found.push(open.get(i)!);
  };
  for (const root of roots) walk(root, IDENTITY, null, IDENTITY, null, 0);

  const groups = new Map<string, ModelPart & { sheets: Set<string> }>();
  for (const { name, box, node } of found) {
    if (isEmpty(box)) continue;
    const { kind, size, dims } = classify(box);
    const key = `${kind}|${name}`;
    const group = groups.get(key) ?? {
      name,
      kind,
      count: 0,
      min: Infinity,
      max: 0,
      total: 0,
      nodes: [],
      sheets: new Set<string>(),
    };
    group.count++;
    group.nodes.push(node);
    group.total += size;
    group.min = Math.min(group.min, size);
    group.max = Math.max(group.max, size);
    if (kind === "sheet") {
      group.thickness = Math.max(group.thickness ?? 0, dims[0]!);
      group.sheets.add(`${round(dims[1]!, 3)}|${round(dims[2]!, 3)}`);
    }
    groups.set(key, group);
  }

  const parts: ModelPart[] = [...groups.values()]
    .map(({ sheets, ...part }) => {
      const only = sheets.size === 1 ? [...sheets][0]!.split("|").map(Number) : null;
      return {
        ...part,
        min: round(part.min === Infinity ? 0 : part.min),
        max: round(part.max),
        total: round(part.total),
        ...(part.thickness !== undefined ? { thickness: round(part.thickness) } : {}),
        ...(only ? { sheet: [only[1]!, only[0]!] as [number, number] } : {}),
      };
    })
    .sort(
      (a, b) =>
        ORDER[a.kind] - ORDER[b.kind] ||
        b.total - a.total ||
        b.count - a.count ||
        a.name.localeCompare(b.name),
    );

  const size = isEmpty(scene)
    ? { width: 0, height: 0, depth: 0 }
    : {
        width: round(scene.max[0] - scene.min[0]),
        height: round(scene.max[1] - scene.min[1]),
        depth: round(scene.max[2] - scene.min[2]),
      };
  const finishMaterial = (json.materials ?? []).some((m) => m?.name === GLB_FINISH_MATERIAL);
  return { size, parts, finishMaterial };
}

/** Chave de um grupo de peças (a mesma «Parte» pode ser chapa e peça pequena). */
export const partKey = (part: Pick<ModelPart, "kind" | "name">) => `${part.kind}|${part.name}`;

/** Escolhas do Bruno na coluna «Leva a cor», por grupo (products.model_paint). */
export type PaintChoices = Record<string, boolean>;

/** Leva a cor sem o Bruno escolher: perfis e chapas, se o ficheiro não tiver «acabamento». */
export function paintsByDefault(part: Pick<ModelPart, "kind">, finishMaterial: boolean): boolean {
  return !finishMaterial && (part.kind === "profile" || part.kind === "sheet");
}

export function partPainted(
  part: Pick<ModelPart, "kind" | "name">,
  model: Pick<ModelParts, "finishMaterial">,
  choices: PaintChoices | null,
): boolean {
  return choices?.[partKey(part)] ?? paintsByDefault(part, model.finishMaterial);
}

/** Nós do glTF que levam a cor escolhida pelo cliente. */
export function paintedNodes(model: ModelParts, choices: PaintChoices | null): number[] {
  return model.parts
    .filter((part) => partPainted(part, model, choices))
    .flatMap((part) => part.nodes)
    .sort((a, b) => a - b);
}
