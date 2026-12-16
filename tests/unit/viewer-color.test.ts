import { describe, expect, it } from "vitest";
import { viewerColor } from "@/lib/viewer-color";

const options = [
  { key: "largura", type: "dimension", values: [] },
  {
    key: "material",
    type: "choice",
    values: [
      { key: "ferro", swatchHex: null },
      { key: "inox", swatchHex: null },
    ],
  },
  {
    key: "cor",
    type: "choice",
    values: [
      { key: "ral7016", swatchHex: "#383E42" },
      { key: "ral9016", swatchHex: "#F1F0EA" },
      { key: "outra", swatchHex: null },
    ],
  },
];
const all = () => true;

describe("viewerColor", () => {
  it("a cor do valor escolhido, em minúsculas", () => {
    expect(viewerColor(options, { material: "ferro", cor: "ral7016" }, all)).toBe("#383e42");
  });

  it("opção escondida por uma regra não pinta (inox esconde a cor)", () => {
    const visible = (key: string) => key !== "cor";
    expect(viewerColor(options, { material: "inox", cor: "ral7016" }, visible)).toBeNull();
  });

  it("valor sem amostra ou inválida → sem cor", () => {
    expect(viewerColor(options, { cor: "outra" }, all)).toBeNull();
    const bad = [{ key: "cor", type: "choice", values: [{ key: "x", swatchHex: "red" }] }];
    expect(viewerColor(bad, { cor: "x" }, all)).toBeNull();
  });

  it("a primeira opção visível com cor ganha", () => {
    const two = [
      ...options,
      { key: "cor2", type: "choice", values: [{ key: "preto", swatchHex: "#000000" }] },
    ];
    expect(viewerColor(two, { cor: "ral9016", cor2: "preto" }, all)).toBe("#f1f0ea");
  });
});
