/**
 * Junta um ficheiro a um envio do backoffice. Com o R2, o ficheiro vai do browser
 * direto para lá (endereço assinado por /admin/envios) e no formulário segue só a
 * chave (`upload`); sem R2 (local, CI) segue o próprio ficheiro (`file`).
 */
import type { UploadPurpose } from "@/lib/uploads";

type Prepared =
  | { ok: true; direct: false }
  | { ok: true; direct: true; key: string; url: string; contentType: string }
  | { ok: false; message: string };

const FAILED = "Não foi possível enviar. Verifique a ligação e tente de novo.";

export async function attachUpload(
  form: FormData,
  file: File,
  purpose: UploadPurpose,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const response = await fetch("/admin/envios", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ purpose, size: file.size, type: file.type }),
  }).catch(() => null);
  const prepared = (await response?.json().catch(() => null)) as Prepared | null;
  if (!prepared) return { ok: false, message: FAILED };
  if (!prepared.ok) return prepared;
  if (!prepared.direct) {
    form.set("file", file);
    return { ok: true };
  }
  // O tipo é o que o servidor assinou (o browser deixa o de um .glb vazio).
  const put = await fetch(prepared.url, {
    method: "PUT",
    body: file,
    headers: { "Content-Type": prepared.contentType },
  }).catch(() => null);
  if (!put?.ok) return { ok: false, message: FAILED };
  form.set("upload", prepared.key);
  return { ok: true };
}
