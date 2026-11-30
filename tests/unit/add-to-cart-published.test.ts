import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * O carrinho só aceita a versão publicada: addToCartAction chamada à mão (por
 * exemplo a partir da pré-visualização de um rascunho) não pode receber o id do
 * rascunho e calcula sempre com products.published_version_id. A BD fica
 * simulada: a primeira leitura é a do produto; o modelo de preço é um espião.
 */
const productRows: { versionId: string | null }[][] = [];
const loadPricingModel = vi.fn();
vi.mock("@/db/client", () => ({
  db: {
    select: () => ({ from: () => ({ where: async () => productRows.shift() ?? [] }) }),
  },
}));
vi.mock("@/server/catalog/formula", () => ({
  loadPricingModel: (...args: unknown[]) => loadPricingModel(...args),
}));
vi.mock("@/server/catalog/products", () => ({ listVersionOptions: async () => [] }));
vi.mock("@/server/settings", () => ({
  getSetting: async () => ({ days: 30 }),
  getVatRate: async () => "0.23",
}));
vi.mock("@/server/rate-limit", () => ({ allowRequest: async () => true }));
vi.mock("@/server/store/current-cart", () => ({ getCurrentCart: async () => ({ id: "cart-1" }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));
vi.mock("@/lib/log", () => ({ log: { error: vi.fn(), info: vi.fn() } }));

const { addToCartAction } = await import("@/app/[locale]/(loja)/carrinho/actions");

const PRODUCT = "6f1f2c3a-8b4d-4e5f-9a0b-1c2d3e4f5a6b";
const PUBLISHED = "7a1f2c3a-8b4d-4e5f-9a0b-1c2d3e4f5a6c";

beforeEach(() => {
  productRows.length = 0;
  loadPricingModel.mockReset();
  loadPricingModel.mockResolvedValue(null);
});

describe("addToCartAction e a versão publicada", () => {
  it("produto só com rascunho (nunca publicado): not_found, sem calcular nenhuma versão", async () => {
    productRows.push([{ versionId: null }]);
    expect(await addToCartAction(PRODUCT, "pt", { largura: 3000 }, 1)).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(loadPricingModel).not.toHaveBeenCalled();
  });

  it("produto arquivado ou inexistente: not_found", async () => {
    productRows.push([]);
    expect(await addToCartAction(PRODUCT, "pt", {}, 1)).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(loadPricingModel).not.toHaveBeenCalled();
  });

  it("rascunho diferente do publicado: calcula com a versão publicada, nunca a do rascunho", async () => {
    productRows.push([{ versionId: PUBLISHED }]);
    await addToCartAction(PRODUCT, "pt", { largura: 3000 }, 1);
    expect(loadPricingModel).toHaveBeenCalledTimes(1);
    expect(loadPricingModel).toHaveBeenCalledWith(PUBLISHED);
  });
});
