import { afterEach, describe, expect, it, vi } from "vitest";
import { checkUpload, isStagedKey, purposeOfKey, uploadContentType } from "@/lib/uploads";
import type { ObjectStorage } from "@/server/storage";

const KEY = "envios/0b8f8c7e-1d2a-4c3b-9e4f-5a6b7c8d9e0f.glb";

describe("regras dos envios diretos", () => {
  it("limites: 40 MB para modelos, 10 MB para imagens", () => {
    expect(checkUpload("model", 40 * 1024 * 1024, "")).toMatchObject({ ok: true });
    expect(checkUpload("model", 40 * 1024 * 1024 + 1, "")).toEqual({
      ok: false,
      message: "O ficheiro tem mais de 40 MB: exporte com menos detalhe.",
    });
    expect(checkUpload("image", 10 * 1024 * 1024 + 1, "image/jpeg")).toMatchObject({ ok: false });
    expect(checkUpload("image", 0, "image/jpeg")).toMatchObject({ ok: false });
  });

  it("o tipo do modelo é sempre o mesmo; as imagens só JPEG, PNG ou WebP", () => {
    expect(uploadContentType("model", "")).toBe("model/gltf-binary");
    expect(checkUpload("image", 100, "image/png")).toEqual({
      ok: true,
      contentType: "image/png",
      extension: "png",
    });
    expect(checkUpload("image", 100, "image/gif")).toEqual({
      ok: false,
      message: "Use uma imagem JPEG, PNG ou WebP.",
    });
  });

  it("só aceita chaves da pasta dos envios, com uuid", () => {
    expect(isStagedKey(KEY)).toBe(true);
    expect(isStagedKey("modelos/0b8f8c7e-1d2a-4c3b-9e4f-5a6b7c8d9e0f.glb")).toBe(false);
    expect(isStagedKey("envios/../modelos/x.glb")).toBe(false);
    expect(isStagedKey("envios/qualquer.glb")).toBe(false);
    expect(purposeOfKey(KEY)).toBe("model");
    expect(purposeOfKey(KEY.replace(".glb", ".jpg"))).toBe("image");
  });
});

const { files } = vi.hoisted(() => ({ files: new Map<string, Buffer>() }));
vi.mock("@/server/storage", async (original) => {
  const fake: ObjectStorage = {
    put: async (key, body) => void files.set(key, body),
    get: async (key) =>
      files.has(key) ? { body: files.get(key)!, contentType: "model/gltf-binary" } : null,
    delete: async (key) => void files.delete(key),
    size: async (key) => files.get(key)?.length ?? null,
  };
  return { ...(await original<typeof import("@/server/storage")>()), getStorage: () => fake };
});

describe("takeStagedFile", () => {
  afterEach(() => files.clear());

  it("devolve o ficheiro e apaga o enviado", async () => {
    const { takeStagedFile } = await import("@/server/storage/staged");
    files.set(KEY, Buffer.from("glTF"));
    const file = await takeStagedFile(KEY, "model");
    expect(file?.size).toBe(4);
    expect(file?.type).toBe("model/gltf-binary");
    expect(files.has(KEY)).toBe(false);
  });

  it("recusa outro tipo de envio, chaves de fora e ficheiros acima do limite", async () => {
    const { takeStagedFile } = await import("@/server/storage/staged");
    files.set(KEY, Buffer.from("glTF"));
    expect(await takeStagedFile(KEY, "image")).toBeNull();
    expect(files.has(KEY)).toBe(true); // nem lhe toca: não é dele
    expect(await takeStagedFile("modelos/a.glb", "model")).toBeNull();
    files.set(KEY, Buffer.alloc(40 * 1024 * 1024 + 1));
    expect(await takeStagedFile(KEY, "model")).toBeNull();
    expect(files.has(KEY)).toBe(false); // grande demais: apagado
  });

  it("sem R2 o envio é pelo caminho normal", async () => {
    const { prepareUpload } = await import("@/server/storage/staged");
    expect(await prepareUpload("model", 1000, "")).toEqual({ ok: true, direct: false });
  });
});
