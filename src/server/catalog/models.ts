/**
 * Modelo 3D (GLB exportado do TopSolid) de cada produto. Guarda-se tal como vem
 * (sem conversão no servidor: decisão n.º 2 do CLAUDE.md), depois de confirmar que
 * é um GLB que a loja lê; os nomes das peças que faltam são avisos, não erros.
 * No beta o 3D só muda a cor; as medidas não mexem no modelo.
 *
 * No envio lê-se também a lista de peças (src/lib/glb-parts.ts) e guarda-se com os
 * avisos em products.model_info: o passo 1 não volta a ler o ficheiro.
 */
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { products } from "@/db/schema";
import { glbWarnings, inspectGlb } from "@/lib/glb";
import { MODEL_INFO_VERSION, type ModelInfo, modelParts } from "@/lib/glb-parts";
import { log } from "@/lib/log";
import { getStorage, keyFromUrl, mediaUrl } from "@/server/storage";

/** Um portão exportado com detalhe fica abaixo disto; acima pesa demais para a loja. */
export const MAX_MODEL_BYTES = 40 * 1024 * 1024;

export type ModelResult =
  { ok: true; url: string | null; info: ModelInfo | null } | { ok: false; message: string };

/** Avisos e peças de um ficheiro já validado. */
function readModel(body: Uint8Array): ModelInfo {
  const inspected = inspectGlb(body);
  return {
    version: MODEL_INFO_VERSION,
    warnings: inspected.ok ? glbWarnings(inspected.info) : [inspected.message],
    parts: inspected.ok ? modelParts(body) : null,
  };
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
    .set({ modelGlbUrl: url, modelInfo: info })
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
    .set({ modelGlbUrl: null, modelInfo: null })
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
