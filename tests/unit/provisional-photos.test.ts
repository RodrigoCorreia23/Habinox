import { describe, expect, it } from "vitest";
import { categoryTransitionName, provisionalCategoryPhoto } from "@/lib/provisional-photos";

describe("provisionalCategoryPhoto", () => {
  it("dá sempre a mesma fotografia à mesma categoria", () => {
    expect(provisionalCategoryPhoto("portoes")).toBe(provisionalCategoryPhoto("portoes"));
  });

  it("escolhe uma fotografia da família quando o endereço a diz", () => {
    expect(provisionalCategoryPhoto("portoes")).toMatch(/\/portao-/);
    expect(provisionalCategoryPhoto("portoes-de-correr")).toMatch(/\/portao-/);
    expect(provisionalCategoryPhoto("escadas")).toMatch(/\/escada-/);
    expect(provisionalCategoryPhoto("guardas")).toMatch(/\/guarda-/);
    expect(provisionalCategoryPhoto("caixas-de-correio")).toBe(
      "/home/provisorio/caixa-correio.webp",
    );
  });

  it("sem família conhecida, usa uma das provisórias", () => {
    expect(provisionalCategoryPhoto("vedacoes")).toMatch(/^\/home\/provisorio\/.+\.webp$/);
  });
});

describe("categoryTransitionName", () => {
  it("é um nome CSS válido", () => {
    expect(categoryTransitionName("portoes-de-correr")).toBe("categoria-portoes-de-correr");
    expect(categoryTransitionName("a b/ç")).toMatch(/^categoria-[a-z0-9-]+$/i);
  });
});
