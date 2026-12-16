/**
 * Envio de imagens do backoffice. Rota e não server action: as server actions
 * estão limitadas a 1 MB por pedido. Categorias: uma imagem (save/remove).
 * Produtos: acrescentar uma fotografia à galeria (add); remover, ordenar e o
 * ponto de foco de cada fotografia fazem-se por server actions.
 */
import { z } from "zod";
import { focusSchema } from "@/lib/images";
import { log } from "@/lib/log";
import { getSession } from "@/server/auth/session";
import { removeImage, setImage } from "@/server/catalog/images";
import { addProductPhoto } from "@/server/catalog/product-photos";

const fieldsSchema = z.object({
  slot: z.enum(["category", "product"]),
  id: z.uuid(),
  action: z.enum(["save", "remove", "add"]),
  focusX: z.coerce.number().optional(),
  focusY: z.coerce.number().optional(),
});

export async function POST(request: Request) {
  const session = await getSession();
  if (session?.user.role !== "admin")
    return Response.json({ ok: false, message: "Sem acesso." }, { status: 403 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ ok: false, message: "Pedido inválido." }, { status: 400 });
  }
  const parsed = fieldsSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return Response.json({ ok: false, message: "Pedido inválido." }, { status: 400 });
  const { slot, id, action, focusX, focusY } = parsed.data;
  // Cada tipo só aceita as suas ações (a imagem principal do produto é a 1.ª fotografia).
  if ((slot === "product") !== (action === "add"))
    return Response.json({ ok: false, message: "Pedido inválido." }, { status: 400 });

  try {
    if (action === "add") {
      const file = form.get("file");
      const result = await addProductPhoto(id, file instanceof File && file.size > 0 ? file : null);
      if (result.ok) log.info("photo.added", { id, userId: session.user.id });
      return Response.json(result, { status: result.ok ? 200 : 400 });
    }
    if (action === "remove") {
      const result = await removeImage(slot, id);
      log.info("image.removed", { slot, id, userId: session.user.id });
      return Response.json(result, { status: result.ok ? 200 : 400 });
    }
    const focus = focusSchema.safeParse({ x: focusX, y: focusY });
    if (!focus.success)
      return Response.json({ ok: false, message: "Ponto de foco inválido." }, { status: 400 });
    const file = form.get("file");
    const result = await setImage(
      slot,
      id,
      file instanceof File && file.size > 0 ? file : null,
      focus.data,
    );
    if (result.ok) log.info("image.saved", { slot, id, userId: session.user.id, url: result.url });
    return Response.json(result, { status: result.ok ? 200 : 400 });
  } catch (error) {
    log.error("image.failed", { slot, id, error });
    return Response.json(
      { ok: false, message: "Não foi possível guardar a imagem." },
      { status: 500 },
    );
  }
}
