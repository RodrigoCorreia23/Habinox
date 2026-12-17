import { afterEach, describe, expect, it, vi } from "vitest";
import { R2Storage } from "@/server/storage";

const storage = new R2Storage("conta123", "chave", "segredo", "habinox-demo");
const BASE = "https://conta123.r2.cloudflarestorage.com/habinox-demo";

function mockFetch(response: Response) {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const sent = (fetchMock: ReturnType<typeof mockFetch>) => fetchMock.mock.calls[0]![0] as Request;

afterEach(() => vi.unstubAllGlobals());

describe("R2Storage", () => {
  it("guarda com PUT assinado no bucket", async () => {
    const fetchMock = mockFetch(new Response(null, { status: 200 }));
    await storage.put("produtos/a.webp", Buffer.from("x"), "image/webp");
    // Corpo em bytes (com tamanho), não num Request: o fetch do Next tornava-o stream.
    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit];
    expect(init.method).toBe("PUT");
    expect(url).toBe(`${BASE}/produtos/a.webp`);
    expect(init.body).toBeInstanceOf(Uint8Array);
    const headers = new Headers(init.headers);
    expect(headers.get("Content-Type")).toBe("image/webp");
    expect(headers.get("Authorization")).toMatch(/^AWS4-HMAC-SHA256 Credential=chave\//);
  });

  it("falha se o R2 recusar guardar", async () => {
    mockFetch(new Response("negado", { status: 403 }));
    await expect(storage.put("produtos/a.webp", Buffer.from("x"), "image/webp")).rejects.toThrow(
      /403/,
    );
  });

  it("lê o ficheiro e o tipo; 404 dá null", async () => {
    mockFetch(
      new Response("abc", { status: 200, headers: { "Content-Type": "model/gltf-binary" } }),
    );
    const object = await storage.get("modelos/m.glb");
    expect(object?.body.toString()).toBe("abc");
    expect(object?.contentType).toBe("model/gltf-binary");
    mockFetch(new Response(null, { status: 404 }));
    expect(await storage.get("modelos/m.glb")).toBeNull();
  });

  it("tamanho por HEAD, sem ler o ficheiro; 404 dá null", async () => {
    const fetchMock = mockFetch(
      new Response(null, { status: 200, headers: { "Content-Length": "7340032" } }),
    );
    expect(await storage.size("envios/a.glb")).toBe(7340032);
    expect(sent(fetchMock).method).toBe("HEAD");
    mockFetch(new Response(null, { status: 404 }));
    expect(await storage.size("envios/a.glb")).toBeNull();
  });

  it("endereço de envio com o tipo e o tamanho na assinatura", async () => {
    const url = new URL(await storage.presignPut("envios/a.glb", "model/gltf-binary", 1234, 900));
    expect(`${url.origin}${url.pathname}`).toBe(`${BASE}/envios/a.glb`);
    expect(url.searchParams.get("X-Amz-Expires")).toBe("900");
    expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe("content-length;content-type;host");
    expect(url.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("endereço de leitura temporário", async () => {
    const url = new URL(await storage.presignGet("modelos/m.glb", 3600));
    expect(url.pathname).toBe("/habinox-demo/modelos/m.glb");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("3600");
  });

  it("apagar um ficheiro que já não existe não é erro", async () => {
    const fetchMock = mockFetch(new Response(null, { status: 404 }));
    await storage.delete("produtos/a.webp");
    expect(sent(fetchMock).method).toBe("DELETE");
  });

  it("recusa chaves que saem do bucket", async () => {
    mockFetch(new Response(null, { status: 200 }));
    await expect(storage.get("../outro/x")).rejects.toThrow(/Chave inválida/);
  });
});
