"use server";

/**
 * Fotografias do produto: remover, mudar a ordem e o ponto de foco. O envio de
 * fotografias novas vai por POST /admin/imagens (as server actions só aceitam 1 MB).
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { focusSchema } from "@/lib/images";
import { log } from "@/lib/log";
import { requireAdmin } from "@/server/auth/session";
import {
  moveProductPhoto,
  removeProductPhoto,
  setProductPhotoFocus,
} from "@/server/catalog/product-photos";

type Result = { ok: boolean; message?: string };

const uuid = z.uuid();
const moveSchema = z.enum(["up", "down", "first"]);

/** A loja (categoria e página do produto) lê as fotografias: refaz tudo o que as mostra. */
function revalidate(productId: string) {
  revalidatePath(`/admin/produtos/${productId}`);
  revalidatePath("/admin/produtos");
  revalidatePath("/[locale]", "layout");
}

export async function removeProductPhotoAction(photoId: string): Promise<Result> {
  const session = await requireAdmin("/admin/produtos");
  if (!uuid.safeParse(photoId).success) return { ok: false, message: "Pedido inválido." };
  const result = await removeProductPhoto(photoId);
  if (!result.ok) return result;
  log.info("photo.removed", { photoId, productId: result.productId, userId: session.user.id });
  revalidate(result.productId!);
  return { ok: true };
}

export async function moveProductPhotoAction(photoId: string, move: string): Promise<Result> {
  const session = await requireAdmin("/admin/produtos");
  const parsedMove = moveSchema.safeParse(move);
  if (!uuid.safeParse(photoId).success || !parsedMove.success)
    return { ok: false, message: "Pedido inválido." };
  const result = await moveProductPhoto(photoId, parsedMove.data);
  if (!result.ok) return result;
  log.info("photo.moved", { photoId, move, userId: session.user.id });
  revalidate(result.productId!);
  return { ok: true };
}

export async function setProductPhotoFocusAction(
  photoId: string,
  focus: { x: number; y: number },
): Promise<Result> {
  await requireAdmin("/admin/produtos");
  const parsedFocus = focusSchema.safeParse(focus);
  if (!uuid.safeParse(photoId).success || !parsedFocus.success)
    return { ok: false, message: "Pedido inválido." };
  const result = await setProductPhotoFocus(photoId, parsedFocus.data);
  if (!result.ok) return result;
  revalidate(result.productId!);
  return { ok: true };
}
