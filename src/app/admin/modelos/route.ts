/**
 * Envio do modelo 3D (GLB) de um produto. Rota e não server action: as server
 * actions estão limitadas a 1 MB por pedido e um GLB tem vários MB.
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { log } from "@/lib/log";
import { getSession } from "@/server/auth/session";
import { removeProductModel, setProductModel } from "@/server/catalog/models";

const fieldsSchema = z.object({ id: z.uuid(), action: z.enum(["save", "remove"]) });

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
  const parsed = fieldsSchema.safeParse({ id: form.get("id"), action: form.get("action") });
  if (!parsed.success)
    return Response.json({ ok: false, message: "Pedido inválido." }, { status: 400 });
  const { id, action } = parsed.data;

  try {
    const file = form.get("file");
    const result =
      action === "remove"
        ? await removeProductModel(id)
        : file instanceof File
          ? await setProductModel(id, file)
          : ({ ok: false, message: "Escolha um ficheiro GLB." } as const);
    if (result.ok) {
      log.info(action === "remove" ? "model.removed" : "model.saved", {
        productId: id,
        userId: session.user.id,
        url: result.url,
        warnings: result.info?.warnings.length ?? 0,
        parts: result.info?.parts?.parts.length ?? 0,
      });
      revalidatePath(`/admin/produtos/${id}`);
    }
    return Response.json(result, { status: result.ok ? 200 : 400 });
  } catch (error) {
    log.error("model.failed", { productId: id, error });
    return Response.json(
      { ok: false, message: "Não foi possível guardar o modelo." },
      { status: 500 },
    );
  }
}
