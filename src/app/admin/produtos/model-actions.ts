"use server";

/**
 * Coluna «Leva a cor» das peças do modelo 3D (passo 1 do produto). Muda logo na
 * loja, como o modelo e as fotografias (não tem versões).
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { PaintChoices } from "@/lib/glb-parts";
import { log } from "@/lib/log";
import { requireAdmin } from "@/server/auth/session";
import { setModelPartPaint } from "@/server/catalog/models";

const input = z.object({
  productId: z.uuid(),
  key: z.string().min(1).max(300),
  painted: z.boolean(),
});

export async function setModelPartPaintAction(
  productId: string,
  key: string,
  painted: boolean,
): Promise<{ ok: true; choices: PaintChoices } | { ok: false; message: string }> {
  const session = await requireAdmin("/admin/produtos");
  const parsed = input.safeParse({ productId, key, painted });
  if (!parsed.success) return { ok: false, message: "Pedido inválido." };
  const result = await setModelPartPaint(productId, key, painted);
  if (!result.ok) return result;
  log.info("model.paint_changed", { productId, key, painted, userId: session.user.id });
  revalidatePath(`/admin/produtos/${productId}`);
  revalidatePath("/[locale]", "layout");
  return result;
}
