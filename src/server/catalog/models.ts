/**
 * Modelo 3D (GLB exportado do TopSolid) de cada produto. Guarda-se tal como vem
 * (sem conversão no servidor: decisão n.º 2 do CLAUDE.md), depois de confirmar que
 * é um GLB que a loja lê; os nomes das peças que faltam são avisos, não erros.
 * No beta o 3D só muda a cor; as medidas não mexem no modelo.
 *
 * No envio lê-se também a lista de peças (src/lib/glb-parts.ts) e guarda-se com os
 * avisos em products.model_info: o passo 1 não volta a ler o ficheiro. A coluna
 * «Leva a cor» (products.model_paint) limpa-se ao trocar ou remover o modelo.
 */
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { products } from "@/db/schema";
import { GLB_FINISH_MATERIAL, glbWarnings, inspectGlb } from "@/lib/glb";
import {
  MODEL_INFO_VERSION,
  type ModelInfo,
  type PaintChoices,
  modelParts,
  paintedNodes,
  paintsByDefault,
} from "@/lib/glb-parts";
import { log } from "@/lib/log";
import { getStorage, keyFromUrl, mediaUrl } from "@/server/storage";

/** Um portão exportado com detalhe fica abaixo disto; acima pesa demais para a loja. */
export const MAX_MODEL_BYTES = 40 * 1024 * 1024;

export type ModelResult =
  { ok: true; url: string | null; info: ModelInfo | null } | { ok: false; message: string };

/** Avisos e peças de um ficheiro já validado. */
function readModel(body: Uint8Array): ModelInfo {
  const inspected = inspectGlb(body);
  if (!inspected.ok)
    return { version: MODEL_INFO_VERSION, warnings: [inspected.message], parts: null };
  const parts = modelParts(body);
  // Sem «acabamento», a cor vai para os perfis e as chapas: o aviso só vale se não houver.
  const colourByParts = parts?.parts.some((part) => paintsByDefault(part, false)) ?? false;
  const warnings = glbWarnings(inspected.info).filter(
    (warning) => !(colourByParts && warning.includes(`«${GLB_FINISH_MATERIAL}»`)),
  );
  return { version: MODEL_INFO_VERSION, warnings, parts };
}

export async function setProductModel(productId: string, file: File): Promise<ModelResult> {
  if (file.size === 0) return { ok: false, message: "Escolha um ficheiro GLB." };
  if (file.size > MAX_MODEL_BYTES)
    return { ok: false, message: "O ficheiro tem mais de 40 MB: exporte com menos detalhe." };
  const [row] = await db
    .select({ url: products.modelGlbUrl })
    .from(products)
    .where(eq(products.id, productId));
  if (!row) return { ok: false, message: "Produto não encontrado." };

  const body = Buffer.from(await file.arrayBuffer());
  const inspected = inspectGlb(body);
  if (!inspected.ok) return inspected;

  const key = `modelos/${randomUUID()}.glb`;
  const storage = getStorage();
  await storage.put(key, body, "model/gltf-binary");
  const url = mediaUrl(key);
  const info = readModel(body);
  await db
    .update(products)
    .set({ modelGlbUrl: url, modelInfo: info, modelPaint: null })
    .where(eq(products.id, productId));

  // O anterior já não é usado (as encomendas guardam a configuração, não o modelo).
  const oldKey = keyFromUrl(row.url);
  if (oldKey)
    await storage
      .delete(oldKey)
      .catch((error: unknown) => log.warn("model.delete_failed", { key: oldKey, error }));
  return { ok: true, url, info };
}

export async function removeProductModel(productId: string): Promise<ModelResult> {
  const [row] = await db
    .select({ url: products.modelGlbUrl })
    .from(products)
    .where(eq(products.id, productId));
  if (!row) return { ok: false, message: "Produto não encontrado." };
  await db
    .update(products)
    .set({ modelGlbUrl: null, modelInfo: null, modelPaint: null })
    .where(eq(products.id, productId));
  const oldKey = keyFromUrl(row.url);
  if (oldKey) await getStorage().delete(oldKey);
  return { ok: true, url: null, info: null };
}

/**
 * Avisos e peças do modelo guardado, para o passo 1 do produto. Vêm do que se leu no
 * envio; um modelo antigo (ou lido com outra versão) lê-se uma vez e fica guardado.
 */
export async function productModelInfo(product: {
  id: string;
  modelGlbUrl: string | null;
  modelInfo: ModelInfo | null;
}): Promise<ModelInfo | null> {
  const key = keyFromUrl(product.modelGlbUrl);
  if (!key) return null;
  if (product.modelInfo?.version === MODEL_INFO_VERSION) return product.modelInfo;
  // Uma falha do armazenamento não pode derrubar o editor de produto.
  try {
    const stored = await getStorage().get(key);
    if (!stored)
      return {
        version: MODEL_INFO_VERSION,
        warnings: ["O ficheiro do modelo não foi encontrado: envie-o de novo."],
        parts: null,
      };
    const info = readModel(stored.body);
    // Só se guarda se o modelo não tiver mudado entretanto.
    await db
      .update(products)
      .set({ modelInfo: info })
      .where(and(eq(products.id, product.id), eq(products.modelGlbUrl, product.modelGlbUrl!)));
    return info;
  } catch (error) {
    log.warn("model.check_failed", { key, error });
    return {
      version: MODEL_INFO_VERSION,
      warnings: ["Não foi possível verificar o ficheiro do modelo agora."],
      parts: null,
    };
  }
}

/**
 * Coluna «Leva a cor» de um grupo de peças. Só se guarda o que difere da regra
 * (perfis e chapas levam a cor). Muda logo na loja, como o modelo e as fotografias.
 */
export async function setModelPartPaint(
  productId: string,
  key: string,
  painted: boolean,
): Promise<{ ok: true; choices: PaintChoices } | { ok: false; message: string }> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ info: products.modelInfo, paint: products.modelPaint })
      .from(products)
      .where(eq(products.id, productId))
      .for("update");
    if (!row) return { ok: false, message: "Produto não encontrado." };
    const model = row.info?.version === MODEL_INFO_VERSION ? row.info.parts : null;
    const part = model?.parts.find((p) => `${p.kind}|${p.name}` === key);
    if (!model || !part) return { ok: false, message: "Esta peça já não está no modelo." };
    const choices: PaintChoices = { ...row.paint };
    if (painted === paintsByDefault(part, model.finishMaterial)) delete choices[key];
    else choices[key] = painted;
    await tx
      .update(products)
      .set({ modelPaint: Object.keys(choices).length > 0 ? choices : null })
      .where(eq(products.id, productId));
    return { ok: true, choices };
  });
}

/**
 * Nós do modelo que levam a cor escolhida, para a loja (sem ler o ficheiro). Null
 * quando ainda não se leram as peças com esta versão: aí só conta o material
 * «acabamento», como antes.
 */
export function modelPaintNodes(product: {
  modelInfo: ModelInfo | null;
  modelPaint: PaintChoices | null;
}): number[] | null {
  const model = product.modelInfo?.version === MODEL_INFO_VERSION ? product.modelInfo.parts : null;
  return model ? paintedNodes(model, product.modelPaint) : null;
}
