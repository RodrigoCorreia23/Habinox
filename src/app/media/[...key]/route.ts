import { getStorage, KEY_PATTERN } from "@/server/storage";

/** Validade do endereço assinado dos modelos 3D (o redirecionamento fica em cache menos). */
const MODEL_LINK_SECONDS = 60 * 60;

// Serve os ficheiros guardados. As chaves são únicas (um ficheiro novo por envio),
// por isso podem ficar em cache para sempre. Os modelos 3D (até 40 MB) não passam
// pela função, que na Vercel só devolve até 4,5 MB: com o R2, o browser é mandado
// para um endereço assinado e lê-o de lá (o bucket tem de permitir o GET no CORS).
export async function GET(_request: Request, ctx: RouteContext<"/media/[...key]">) {
  const { key: parts } = await ctx.params;
  const key = parts.join("/");
  if (!KEY_PATTERN.test(key) || key.startsWith("envios/"))
    return new Response("Não encontrado", { status: 404 });
  const storage = getStorage();
  if (key.endsWith(".glb") && storage.presignGet) {
    if ((await storage.size(key)) === null) return new Response("Não encontrado", { status: 404 });
    return new Response(null, {
      status: 302,
      headers: {
        Location: await storage.presignGet(key, MODEL_LINK_SECONDS),
        "Cache-Control": "private, max-age=600",
      },
    });
  }
  const object = await storage.get(key);
  if (!object) return new Response("Não encontrado", { status: 404 });
  return new Response(new Uint8Array(object.body), {
    headers: {
      "Content-Type": object.contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
