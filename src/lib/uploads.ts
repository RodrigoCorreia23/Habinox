/**
 * Envios diretos do browser para o armazenamento (Cloudflare R2). Na Vercel uma
 * função só recebe pedidos até 4,5 MB, por isso os ficheiros grandes (modelos 3D até
 * 40 MB, fotografias até 10 MB) vão do browser para o R2 com um endereço assinado e
 * o servidor só os lê, valida e guarda. Regras puras, partilhadas pelo browser e
 * pelo servidor.
 */
import { ACCEPTED_IMAGE_TYPES, MAX_IMAGE_BYTES } from "./images";

export const MAX_MODEL_BYTES = 40 * 1024 * 1024;

export type UploadPurpose = "model" | "image";

const EXTENSIONS: Record<string, string> = {
  "model/gltf-binary": "glb",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** Pasta dos ficheiros enviados e ainda por validar (apagam-se ao guardar). */
export const STAGING_PREFIX = "envios/";
const STAGED_KEY =
  /^envios\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(glb|jpg|png|webp)$/;

export const isStagedKey = (key: string) => STAGED_KEY.test(key);

/** Limite de cada tipo de envio, em bytes. */
export const uploadLimit = (purpose: UploadPurpose) =>
  purpose === "model" ? MAX_MODEL_BYTES : MAX_IMAGE_BYTES;

/**
 * Tipo com que o ficheiro vai para o R2 (faz parte da assinatura). O browser deixa
 * muitas vezes o tipo de um .glb vazio: o do modelo é sempre o mesmo.
 */
export function uploadContentType(purpose: UploadPurpose, declared: string): string | null {
  if (purpose === "model") return "model/gltf-binary";
  return (ACCEPTED_IMAGE_TYPES as readonly string[]).includes(declared) ? declared : null;
}

export type UploadCheck =
  { ok: true; contentType: string; extension: string } | { ok: false; message: string };

/** O pedido de envio cabe nos limites? (o servidor volta a ver o ficheiro depois). */
export function checkUpload(purpose: UploadPurpose, size: number, declared: string): UploadCheck {
  if (!Number.isInteger(size) || size <= 0)
    return {
      ok: false,
      message: purpose === "model" ? "Escolha um ficheiro GLB." : "Escolha uma imagem.",
    };
  if (size > uploadLimit(purpose))
    return {
      ok: false,
      message:
        purpose === "model"
          ? "O ficheiro tem mais de 40 MB: exporte com menos detalhe."
          : "A imagem tem mais de 10 MB.",
    };
  const contentType = uploadContentType(purpose, declared);
  if (!contentType) return { ok: false, message: "Use uma imagem JPEG, PNG ou WebP." };
  return { ok: true, contentType, extension: EXTENSIONS[contentType]! };
}

/** Tipo de envio pela extensão da chave (um modelo nunca passa por imagem). */
export const purposeOfKey = (key: string): UploadPurpose =>
  key.endsWith(".glb") ? "model" : "image";
