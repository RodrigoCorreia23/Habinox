/**
 * Ficheiros enviados pelo browser direto para o R2 (pasta envios/). O servidor
 * confirma a chave e o tamanho antes de ler, devolve-os como File às mesmas funções
 * do envio normal (validação, conversão, gravação) e apaga sempre o enviado.
 */
import { randomUUID } from "node:crypto";
import { log } from "@/lib/log";
import {
  checkUpload,
  isStagedKey,
  purposeOfKey,
  STAGING_PREFIX,
  type UploadPurpose,
  uploadLimit,
} from "@/lib/uploads";
import { getStorage } from "./index";

/** Quanto tempo vale o endereço do envio. */
const UPLOAD_SECONDS = 15 * 60;

export type PreparedUpload =
  | { ok: true; direct: false }
  | { ok: true; direct: true; key: string; url: string; contentType: string }
  | { ok: false; message: string };

/** Endereço assinado para o browser enviar; sem R2 (local, CI), envia-se como antes. */
export async function prepareUpload(
  purpose: UploadPurpose,
  size: number,
  declaredType: string,
): Promise<PreparedUpload> {
  const check = checkUpload(purpose, size, declaredType);
  if (!check.ok) return check;
  const storage = getStorage();
  if (!storage.presignPut) return { ok: true, direct: false };
  const key = `${STAGING_PREFIX}${randomUUID()}.${check.extension}`;
  const url = await storage.presignPut(key, check.contentType, size, UPLOAD_SECONDS);
  return { ok: true, direct: true, key, url, contentType: check.contentType };
}

/**
 * Lê um ficheiro enviado e apaga-o do R2. Null se a chave não for de um envio do
 * tipo pedido, se não existir ou passar o limite.
 */
export async function takeStagedFile(key: string, purpose: UploadPurpose): Promise<File | null> {
  if (!isStagedKey(key) || purposeOfKey(key) !== purpose) return null;
  const storage = getStorage();
  try {
    const size = await storage.size(key);
    if (size === null || size > uploadLimit(purpose)) return null;
    const object = await storage.get(key);
    if (!object) return null;
    return new File([new Uint8Array(object.body)], key.slice(STAGING_PREFIX.length), {
      type: object.contentType,
    });
  } finally {
    await storage
      .delete(key)
      .catch((error: unknown) => log.warn("upload.staged_delete_failed", { key, error }));
  }
}
