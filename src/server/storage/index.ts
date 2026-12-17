/**
 * Armazenamento de ficheiros (imagens do catálogo; mais tarde GLB e ficheiros
 * técnicos). Atrás de uma interface, como as outras integrações: o adaptador
 * local (uma pasta fora do git, só em development) e o Cloudflare R2 (API S3),
 * escolhido quando há as variáveis R2_*. Fora de development, sem R2, recusa
 * guardar: na Vercel o disco não é persistente e as imagens perder-se-iam.
 * Os ficheiros servem-se sempre por /media/[...key], qualquer que seja o adaptador.
 *
 * Só o R2 sabe dar endereços assinados (`presignPut`/`presignGet`): os envios grandes
 * vão do browser direto para lá e os modelos 3D servem-se de lá, porque na Vercel uma
 * função só recebe e devolve até 4,5 MB. O bucket precisa de uma regra CORS para o
 * domínio da loja (PUT e GET; ver docs/estado.md).
 */
import { AwsClient } from "aws4fetch";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "@/env";

export interface StoredObject {
  body: Buffer;
  contentType: string;
}

export interface ObjectStorage {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<StoredObject | null>;
  delete(key: string): Promise<void>;
  /** Tamanho em bytes, ou null se não existir (sem ler o ficheiro). */
  size(key: string): Promise<number | null>;
  /** Endereço para o browser enviar o ficheiro (com o tipo e o tamanho assinados). */
  presignPut?(key: string, contentType: string, size: number, seconds: number): Promise<string>;
  /** Endereço temporário para o browser ler o ficheiro. */
  presignGet?(key: string, seconds: number): Promise<string>;
}

/** Chaves só com letras, números, - _ . e /, sem ".." (nunca sai da pasta). */
export const KEY_PATTERN = /^(?!.*\.\.)[a-z0-9][a-z0-9/_.-]*$/;

const CONTENT_TYPES: Record<string, string> = {
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".glb": "model/gltf-binary",
};

class LocalStorage implements ObjectStorage {
  constructor(private readonly root: string) {}

  private file(key: string) {
    if (!KEY_PATTERN.test(key)) throw new Error(`Chave inválida: ${key}`);
    return path.join(this.root, key);
  }

  async put(key: string, body: Buffer) {
    const file = this.file(key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, body);
  }

  async get(key: string) {
    try {
      const body = await readFile(this.file(key));
      return { body, contentType: contentTypeOf(key) };
    } catch {
      return null;
    }
  }

  async delete(key: string) {
    await rm(this.file(key), { force: true });
  }

  async size(key: string) {
    try {
      return (await stat(this.file(key))).size;
    } catch {
      return null;
    }
  }
}

const contentTypeOf = (key: string) =>
  CONTENT_TYPES[path.extname(key)] ?? "application/octet-stream";

/** Cloudflare R2 pela API S3, com os pedidos assinados pelo aws4fetch. */
export class R2Storage implements ObjectStorage {
  private readonly client: AwsClient;
  private readonly base: string;

  constructor(accountId: string, accessKeyId: string, secretAccessKey: string, bucket: string) {
    this.client = new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto" });
    this.base = `https://${accountId}.r2.cloudflarestorage.com/${encodeURIComponent(bucket)}`;
  }

  private url(key: string) {
    if (!KEY_PATTERN.test(key)) throw new Error(`Chave inválida: ${key}`);
    return `${this.base}/${key}`;
  }

  // Assina e envia o corpo como bytes, não dentro de um Request: no servidor o Next
  // copia o Request e passa o corpo como stream, sem tamanho, e o R2 recusa (411).
  async put(key: string, body: Buffer, contentType: string) {
    const bytes = new Uint8Array(body);
    const signed = await this.client.sign(this.url(key), {
      method: "PUT",
      body: bytes,
      headers: { "Content-Type": contentType },
    });
    const response = await fetch(signed.url, {
      method: "PUT",
      headers: signed.headers,
      body: bytes,
    });
    if (!response.ok) throw new Error(`R2: falhou guardar ${key} (${response.status})`);
  }

  async get(key: string) {
    const response = await this.client.fetch(this.url(key));
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`R2: falhou ler ${key} (${response.status})`);
    return {
      body: Buffer.from(await response.arrayBuffer()),
      contentType: response.headers.get("Content-Type") ?? contentTypeOf(key),
    };
  }

  async delete(key: string) {
    const response = await this.client.fetch(this.url(key), { method: "DELETE" });
    if (!response.ok && response.status !== 404) {
      throw new Error(`R2: falhou apagar ${key} (${response.status})`);
    }
  }

  async size(key: string) {
    const response = await this.client.fetch(this.url(key), { method: "HEAD" });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`R2: falhou ver ${key} (${response.status})`);
    return Number(response.headers.get("Content-Length") ?? "0");
  }

  // O tamanho e o tipo entram na assinatura: o R2 recusa (403) outro ficheiro.
  async presignPut(key: string, contentType: string, size: number, seconds: number) {
    const signed = await this.client.sign(`${this.url(key)}?X-Amz-Expires=${seconds}`, {
      method: "PUT",
      headers: { "Content-Type": contentType, "Content-Length": String(size) },
      aws: { signQuery: true, allHeaders: true },
    });
    return signed.url;
  }

  async presignGet(key: string, seconds: number) {
    const signed = await this.client.sign(`${this.url(key)}?X-Amz-Expires=${seconds}`, {
      aws: { signQuery: true },
    });
    return signed.url;
  }
}

let storage: ObjectStorage | null = null;

export function getStorage(): ObjectStorage {
  if (storage) return storage;
  if (env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY && env.R2_BUCKET) {
    storage = new R2Storage(
      env.R2_ACCOUNT_ID,
      env.R2_ACCESS_KEY_ID,
      env.R2_SECRET_ACCESS_KEY,
      env.R2_BUCKET,
    );
    return storage;
  }
  if (env.NEXT_PUBLIC_APP_ENV !== "development") {
    throw new Error("Armazenamento não configurado: falta o adaptador R2 e as credenciais");
  }
  storage = new LocalStorage(path.resolve(env.STORAGE_DIR ?? ".data/uploads"));
  return storage;
}

/** URL pública de um ficheiro guardado (servido por /media/[...key]). */
export const mediaUrl = (key: string) => `/media/${key}`;
/** Chave a partir da URL pública, ou null se não for nossa. */
export const keyFromUrl = (url: string | null | undefined) =>
  url?.startsWith("/media/") ? url.slice("/media/".length) : null;
