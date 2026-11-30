import { beforeEach, describe, expect, it, vi } from "vitest";

// A action só fala com a sessão e com o cálculo do preço: os dois ficam simulados.
const getSession = vi.fn();
const priceVersion = vi.fn();
vi.mock("@/server/auth/session", () => ({ getSession: () => getSession() }));
vi.mock("@/server/store/catalog", () => ({
  priceVersion: (...args: unknown[]) => priceVersion(...args),
}));
vi.mock("@/lib/log", () => ({ log: { error: vi.fn(), info: vi.fn() } }));

const { previewQuoteAction } = await import("@/app/[locale]/(loja)/pre-visualizar/actions");

const VERSION = "6f1f2c3a-8b4d-4e5f-9a0b-1c2d3e4f5a6b";
const session = (role: string) => ({ user: { id: "u1", role }, session: { id: "s1" } });

const priced = {
  ok: true,
  productVersionId: VERSION,
  values: { largura: 4000 },
  netCents: 100000,
  vatRate: "0.23",
  vatCents: 23000,
  totalCents: 123000,
  facts: [{ label: "Folhas", value: 2 }],
  summary: [{ key: "largura", name: "Largura", value: "4000 mm" }],
  pricing: {
    ok: true,
    netCents: 100000,
    lines: [{ label: "Chapa", costCents: 50000, margin: "0.35" }],
    variables: {},
  },
};

beforeEach(() => {
  getSession.mockReset();
  priceVersion.mockReset();
  priceVersion.mockResolvedValue(priced);
});

describe("previewQuoteAction", () => {
  it("sem sessão devolve null e não calcula", async () => {
    getSession.mockResolvedValue(null);
    expect(await previewQuoteAction(VERSION, "pt", { largura: 4000 })).toBeNull();
    expect(priceVersion).not.toHaveBeenCalled();
  });

  it("um cliente (ou pro) devolve null e não calcula", async () => {
    for (const role of ["cliente", "pro"]) {
      getSession.mockResolvedValue(session(role));
      expect(await previewQuoteAction(VERSION, "pt", { largura: 4000 })).toBeNull();
    }
    expect(priceVersion).not.toHaveBeenCalled();
  });

  it("verifica o papel em cada chamada, não só na primeira", async () => {
    getSession.mockResolvedValueOnce(session("admin")).mockResolvedValueOnce(null);
    expect(await previewQuoteAction(VERSION, "pt", {})).not.toBeNull();
    expect(await previewQuoteAction(VERSION, "pt", {})).toBeNull();
    expect(getSession).toHaveBeenCalledTimes(2);
  });

  it("id inválido, língua desconhecida ou input fora do formato devolvem null", async () => {
    getSession.mockResolvedValue(session("admin"));
    expect(await previewQuoteAction("abc", "pt", {})).toBeNull();
    expect(await previewQuoteAction(`${VERSION}x`, "pt", {})).toBeNull();
    expect(await previewQuoteAction(VERSION, "xx", {})).toBeNull();
    expect(await previewQuoteAction(VERSION, "pt", { "Largura!": 1 })).toBeNull();
    expect(await previewQuoteAction(VERSION, "pt", { largura: { a: 1 } })).toBeNull();
    expect(await previewQuoteAction(VERSION, "pt", "largura=4000")).toBeNull();
    expect(priceVersion).not.toHaveBeenCalled();
  });

  it("admin recebe só os totais e os factos, sem pricing nem custos", async () => {
    getSession.mockResolvedValue(session("admin"));
    const result = await previewQuoteAction(VERSION, "pt", { largura: 4000 });
    expect(result).toEqual({
      ok: true,
      netCents: 100000,
      vatCents: 23000,
      totalCents: 123000,
      facts: [{ label: "Folhas", value: 2 }],
    });
    expect(result).not.toHaveProperty("pricing");
    expect(JSON.stringify(result)).not.toContain("costCents");
    expect(priceVersion).toHaveBeenCalledWith(VERSION, { largura: 4000 }, "pt");
  });

  it("passa os erros de configuração como estão", async () => {
    getSession.mockResolvedValue(session("admin"));
    const failure = {
      ok: false,
      errors: [{ code: "required", option: "largura" }],
      unavailable: false,
    };
    priceVersion.mockResolvedValue(failure);
    expect(await previewQuoteAction(VERSION, "pt", {})).toEqual(failure);
  });

  it("versão inexistente ou erro no cálculo devolvem null", async () => {
    getSession.mockResolvedValue(session("admin"));
    priceVersion.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("BD em baixo"));
    expect(await previewQuoteAction(VERSION, "pt", {})).toBeNull();
    expect(await previewQuoteAction(VERSION, "pt", {})).toBeNull();
  });
});
