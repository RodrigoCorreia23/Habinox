/**
 * Modelo 3D (GLB exportado do TopSolid) de cada produto. Guarda-se tal como vem
 * (sem conversão no servidor: decisão n.º 2 do CLAUDE.md), depois de confirmar que
 * é um GLB que a loja lê; os nomes das peças que faltam são avisos, não erros.
 * No beta o 3D só muda a cor; as medidas não mexem no modelo.
 */
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { products } from "@/db/schema";
import { glbWarnings, inspectGlb } from "@/lib/glb";
import { log } from "@/lib/log";
import { getStorage, keyFromUrl, mediaUrl } from "@/server/storage";

/** Um portão exportado com detalhe fica abaixo disto; acima pesa demais para a loja. */
export const MAX_MODEL_BYTES = 40 * 1024 * 1024;

export type ModelResult =
  { ok: true; url: string | null; warnings: string[] } | { ok: false; message: string };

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
  await db.update(products).set({ modelGlbUrl: url }).where(eq(products.id, productId));

  // O anterior já não é usado (as encomendas guardam a configuração, não o modelo).
  const oldKey = keyFromUrl(row.url);
  if (oldKey)
    await storage
      .delete(oldKey)
      .catch((error: unknown) => log.warn("model.delete_failed", { key: oldKey, error }));
  return { ok: true, url, warnings: glbWarnings(inspected.info) };
}

export async function removeProductModel(productId: string): Promise<ModelResult> {
  const [row] = await db
    .select({ url: products.modelGlbUrl })
    .from(products)
    .where(eq(products.id, productId));
  if (!row) return { ok: false, message: "Produto não encontrado." };
  await db.update(products).set({ modelGlbUrl: null }).where(eq(products.id, productId));
  const oldKey = keyFromUrl(row.url);
  if (oldKey) await getStorage().delete(oldKey);
  return { ok: true, url: null, warnings: [] };
}

/** Avisos do modelo guardado (para mostrar no backoffice ao abrir o produto). */
export async function modelWarnings(url: string | null): Promise<string[] | null> {
  const key = keyFromUrl(url);
  if (!key) return null;
  // Uma falha do armazenamento não pode derrubar o editor de produto.
  try {
    const stored = await getStorage().get(key);
    if (!stored) return ["O ficheiro do modelo não foi encontrado: envie-o de novo."];
    const inspected = inspectGlb(stored.body);
    return inspected.ok ? glbWarnings(inspected.info) : [inspected.message];
  } catch (error) {
    log.warn("model.check_failed", { key, error });
    return ["Não foi possível verificar o ficheiro do modelo agora."];
  }
}
