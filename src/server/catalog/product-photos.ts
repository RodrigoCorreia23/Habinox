/**
 * Fotografias de um produto (galeria da página do produto). A primeira é a
 * principal: products.image_url/image_focus guardam-na para o cartão 4:5, a
 * lista do backoffice, o painel e o SEO, e só este módulo as escreve, na mesma
 * transação que muda a galeria. O ficheiro só se apaga do armazenamento depois
 * de a BD confirmar.
 */
import { randomUUID } from "node:crypto";
import { asc, count, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { productImages, products } from "@/db/schema";
import type { Focus } from "@/lib/images";
import { log } from "@/lib/log";
import { movePhoto, type PhotoMove, photoLimitProblem } from "@/lib/product-photos";
import { getStorage, keyFromUrl, mediaUrl } from "@/server/storage";
import { convertImage } from "./images";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type PhotoResult = { ok: true } | { ok: false; message: string };

export interface ProductPhoto {
  id: string;
  url: string;
  focus: Focus | null;
}

const order = [asc(productImages.position), asc(productImages.createdAt)];

export async function listProductPhotos(productId: string): Promise<ProductPhoto[]> {
  return db
    .select({ id: productImages.id, url: productImages.url, focus: productImages.focus })
    .from(productImages)
    .where(eq(productImages.productId, productId))
    .orderBy(...order);
}

/** Renumera 0..n pela ordem dada e copia a primeira para o produto. */
async function saveOrder(tx: Tx, productId: string, ids: readonly string[]) {
  for (const [position, id] of ids.entries()) {
    await tx.update(productImages).set({ position }).where(eq(productImages.id, id));
  }
  const [first] = await tx
    .select({ url: productImages.url, focus: productImages.focus })
    .from(productImages)
    .where(eq(productImages.productId, productId))
    .orderBy(...order)
    .limit(1);
  await tx
    .update(products)
    .set({ imageUrl: first?.url ?? null, imageFocus: first ? (first.focus ?? null) : null })
    .where(eq(products.id, productId));
}

async function currentIds(tx: Tx, productId: string) {
  const rows = await tx
    .select({ id: productImages.id })
    .from(productImages)
    .where(eq(productImages.productId, productId))
    .orderBy(...order);
  return rows.map((row) => row.id);
}

/** Bloqueia o produto para que dois envios ao mesmo tempo não passem o limite. */
async function lockProduct(tx: Tx, productId: string) {
  const [row] = await tx
    .select({ id: products.id })
    .from(products)
    .where(eq(products.id, productId))
    .for("update");
  return Boolean(row);
}

function deleteStored(url: string) {
  const key = keyFromUrl(url);
  if (!key) return Promise.resolve();
  return getStorage()
    .delete(key)
    .catch((error: unknown) => log.warn("photo.delete_failed", { key, error }));
}

/** Acrescenta uma fotografia no fim da galeria (a primeira do produto fica principal). */
export async function addProductPhoto(productId: string, file: File | null): Promise<PhotoResult> {
  if (!file) return { ok: false, message: "Escolha uma imagem." };
  const [existing] = await db
    .select({ n: count() })
    .from(productImages)
    .where(eq(productImages.productId, productId));
  const early = photoLimitProblem(existing?.n ?? 0);
  if (early) return { ok: false, message: early };

  const converted = await convertImage("product", file);
  if (!converted.ok) return converted;
  const key = `produtos/${randomUUID()}.webp`;
  await getStorage().put(key, converted.body, "image/webp");
  const url = mediaUrl(key);

  try {
    const result = await db.transaction(async (tx): Promise<PhotoResult> => {
      if (!(await lockProduct(tx, productId))) return { ok: false, message: "Não encontrado." };
      const ids = await currentIds(tx, productId);
      const problem = photoLimitProblem(ids.length);
      if (problem) return { ok: false, message: problem };
      const [created] = await tx
        .insert(productImages)
        .values({ productId, url, position: ids.length })
        .returning({ id: productImages.id });
      await saveOrder(tx, productId, [...ids, created!.id]);
      return { ok: true };
    });
    if (!result.ok) await deleteStored(url);
    return result;
  } catch (error) {
    await deleteStored(url);
    throw error;
  }
}

async function photoOwner(photoId: string) {
  const [row] = await db
    .select({ productId: productImages.productId, url: productImages.url })
    .from(productImages)
    .where(eq(productImages.id, photoId));
  return row ?? null;
}

export async function removeProductPhoto(
  photoId: string,
): Promise<PhotoResult & { productId?: string }> {
  const owner = await photoOwner(photoId);
  if (!owner) return { ok: false, message: "Esta fotografia já não existe." };
  await db.transaction(async (tx) => {
    await lockProduct(tx, owner.productId);
    await tx.delete(productImages).where(eq(productImages.id, photoId));
    await saveOrder(tx, owner.productId, await currentIds(tx, owner.productId));
  });
  await deleteStored(owner.url);
  return { ok: true, productId: owner.productId };
}

export async function moveProductPhoto(
  photoId: string,
  move: PhotoMove,
): Promise<PhotoResult & { productId?: string }> {
  const owner = await photoOwner(photoId);
  if (!owner) return { ok: false, message: "Esta fotografia já não existe." };
  return db.transaction(async (tx) => {
    await lockProduct(tx, owner.productId);
    const next = movePhoto(await currentIds(tx, owner.productId), photoId, move);
    if (!next) return { ok: false as const, message: "Esta fotografia já não existe." };
    await saveOrder(tx, owner.productId, next);
    return { ok: true as const, productId: owner.productId };
  });
}

/** Ponto de foco (o que fica sempre visível no recorte do cartão 4:5). */
export async function setProductPhotoFocus(
  photoId: string,
  focus: Focus,
): Promise<PhotoResult & { productId?: string }> {
  const owner = await photoOwner(photoId);
  if (!owner) return { ok: false, message: "Esta fotografia já não existe." };
  await db.transaction(async (tx) => {
    await lockProduct(tx, owner.productId);
    await tx.update(productImages).set({ focus }).where(eq(productImages.id, photoId));
    await saveOrder(tx, owner.productId, await currentIds(tx, owner.productId));
  });
  return { ok: true, productId: owner.productId };
}
