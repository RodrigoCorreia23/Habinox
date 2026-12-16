import { describe, expect, it } from "vitest";
import { archiveConsequence, productArchiveProblem } from "@/lib/product-archive";

describe("productArchiveProblem", () => {
  it("arquivar pode-se sempre", () => {
    expect(
      productArchiveProblem({ archive: true, categoryArchived: false, categoryName: "Portões" }),
    ).toBeNull();
    expect(
      productArchiveProblem({ archive: true, categoryArchived: true, categoryName: "Portões" }),
    ).toBeNull();
  });

  it("repor numa categoria ativa pode-se", () => {
    expect(
      productArchiveProblem({ archive: false, categoryArchived: false, categoryName: "Portões" }),
    ).toBeNull();
  });

  it("repor numa categoria arquivada é recusado e diz qual", () => {
    expect(
      productArchiveProblem({ archive: false, categoryArchived: true, categoryName: "Portões" }),
    ).toMatch(/«Portões» está arquivada/);
  });
});

describe("archiveConsequence", () => {
  it("diz que sai da loja quando está publicado", () => {
    expect(archiveConsequence(true)).toMatch(/Deixa de aparecer na loja/);
  });

  it("diz que nenhum cliente o vê quando ainda não está na loja", () => {
    expect(archiveConsequence(false)).toMatch(/nenhum cliente o vê/);
  });
});
