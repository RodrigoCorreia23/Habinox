/**
 * Leitura do cabeçalho e do JSON de um GLB (glTF 2.0 binário), sem three nem
 * dependências: serve para validar o ficheiro que o Bruno envia (exportado do
 * TopSolid) e avisar se faltarem as peças combinadas. Puro.
 *
 * Formato: cabeçalho de 12 bytes ("glTF", versão 2, tamanho total), depois
 * blocos [tamanho, tipo, dados]; o primeiro é sempre o JSON.
 */

/** Nomes combinados com o Bruno (email de 2026-10-27, docs/mockup-v2/README.md). */
export const GLB_FINISH_MATERIAL = "acabamento";
export const GLB_MOVING_PARTS = ["folha", "folha_esquerda", "folha_direita"] as const;

/** Extensões que o visualizador sabe ler (Meshopt descomprime no browser, sem rede). */
export const SUPPORTED_EXTENSIONS = new Set([
  "EXT_meshopt_compression",
  "KHR_mesh_quantization",
  "KHR_materials_emissive_strength",
  "KHR_texture_transform",
]);

export interface GlbInfo {
  nodes: string[];
  materials: string[];
  extensionsRequired: string[];
  byteLength: number;
}

export type GlbResult = { ok: true; info: GlbInfo } | { ok: false; message: string };

const MAGIC = 0x46546c67; // "glTF"
const JSON_CHUNK = 0x4e4f534a; // "JSON"

/** O JSON de um GLB válido (glTF 2.0, inteiro); null se não for. */
export function readGlbJson(bytes: Uint8Array): unknown {
  if (bytes.byteLength < 20) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== MAGIC || view.getUint32(4, true) !== 2) return null;
  if (view.getUint32(8, true) !== bytes.byteLength) return null;
  const jsonLength = view.getUint32(12, true);
  if (view.getUint32(16, true) !== JSON_CHUNK || 20 + jsonLength > bytes.byteLength) return null;
  try {
    const json: unknown = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength)));
    return typeof json === "object" && json !== null ? json : null;
  } catch {
    return null;
  }
}

export function inspectGlb(bytes: Uint8Array): GlbResult {
  if (bytes.byteLength < 20) return { ok: false, message: "O ficheiro não é um GLB." };
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== MAGIC) return { ok: false, message: "O ficheiro não é um GLB." };
  const version = view.getUint32(4, true);
  if (version !== 2)
    return { ok: false, message: `GLB na versão ${version}: exporte em glTF 2.0.` };
  if (view.getUint32(8, true) !== bytes.byteLength)
    return { ok: false, message: "O ficheiro está incompleto ou danificado." };

  const jsonLength = view.getUint32(12, true);
  if (view.getUint32(16, true) !== JSON_CHUNK || 20 + jsonLength > bytes.byteLength)
    return { ok: false, message: "O ficheiro está incompleto ou danificado." };

  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength)));
  } catch {
    return { ok: false, message: "O ficheiro está incompleto ou danificado." };
  }
  if (typeof json !== "object" || json === null)
    return { ok: false, message: "O ficheiro está incompleto ou danificado." };

  const doc = json as {
    nodes?: { name?: unknown }[];
    materials?: { name?: unknown }[];
    extensionsRequired?: unknown[];
  };
  const names = (list: { name?: unknown }[] | undefined) =>
    (Array.isArray(list) ? list : [])
      .map((item) => item?.name)
      .filter((name): name is string => typeof name === "string" && name !== "");
  const extensionsRequired = (
    Array.isArray(doc.extensionsRequired) ? doc.extensionsRequired : []
  ).filter((name): name is string => typeof name === "string");

  const unsupported = extensionsRequired.filter((name) => !SUPPORTED_EXTENSIONS.has(name));
  if (unsupported.length > 0)
    return {
      ok: false,
      message: `O ficheiro usa ${unsupported.join(", ")}, que a loja não lê. Exporte sem essa compressão.`,
    };

  return {
    ok: true,
    info: {
      nodes: names(doc.nodes),
      materials: names(doc.materials),
      extensionsRequired,
      byteLength: bytes.byteLength,
    },
  };
}

/**
 * O que falta para o visualizador funcionar como combinado. Não impede guardar:
 * o primeiro ficheiro pode vir com outros nomes e corrige-se depois.
 */
export function glbWarnings(info: GlbInfo): string[] {
  const warnings: string[] = [];
  if (!info.materials.includes(GLB_FINISH_MATERIAL))
    warnings.push(
      `Não há nenhum material chamado «${GLB_FINISH_MATERIAL}»: a cor escolhida pelo cliente não vai aparecer no 3D.`,
    );
  if (!GLB_MOVING_PARTS.some((name) => info.nodes.includes(name)))
    warnings.push(
      `Não há nenhuma peça chamada «${GLB_MOVING_PARTS[0]}» (ou «${GLB_MOVING_PARTS[1]}»/«${GLB_MOVING_PARTS[2]}»): conta para abrir o portão mais tarde.`,
    );
  return warnings;
}
