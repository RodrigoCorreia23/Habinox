/**
 * Prepara um envio direto do browser para o R2 (modelos 3D e imagens grandes): só
 * admin, verifica o tamanho e o tipo e devolve um endereço assinado por 15 minutos.
 * Sem R2 responde `direct: false` e o browser envia pelo caminho normal.
 */
import { z } from "zod";
import { log } from "@/lib/log";
import { getSession } from "@/server/auth/session";
import { prepareUpload } from "@/server/storage/staged";

const bodySchema = z.object({
  purpose: z.enum(["model", "image"]),
  size: z.number().int(),
  type: z.string().max(100),
});

export async function POST(request: Request) {
  const session = await getSession();
  if (session?.user.role !== "admin")
    return Response.json({ ok: false, message: "Sem acesso." }, { status: 403 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return Response.json({ ok: false, message: "Pedido inválido." }, { status: 400 });
  try {
    const result = await prepareUpload(parsed.data.purpose, parsed.data.size, parsed.data.type);
    return Response.json(result, { status: result.ok ? 200 : 400 });
  } catch (error) {
    log.error("upload.prepare_failed", { error });
    return Response.json(
      { ok: false, message: "Não foi possível preparar o envio." },
      { status: 500 },
    );
  }
}
