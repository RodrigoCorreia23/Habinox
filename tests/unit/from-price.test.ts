import { describe, expect, it } from "vitest";
import type { ProductOptionDef, Rule } from "@/lib/options";
import { startingInput } from "@/lib/pricing";

const options: ProductOptionDef[] = [
  { key: "largura", type: "dimension", var: "L", required: true, min: 1000, max: 8000, step: 10 },
  { key: "altura", type: "dimension", var: "H", required: true, min: 800, max: 2500, step: 10 },
  {
    key: "material",
    type: "choice",
    required: true,
    values: [{ key: "ferro" }, { key: "inox" }],
  },
  {
    key: "acabamento",
    type: "choice",
    required: true,
    values: [{ key: "lacado" }, { key: "escovado" }],
  },
  { key: "motor", type: "boolean", required: false },
];
const meta = [
  { key: "material", values: [{ key: "inox", isDefault: true }], defaultValue: null },
  { key: "acabamento", values: [{ key: "lacado", isDefault: true }], defaultValue: null },
  { key: "motor", values: [], defaultValue: true },
];

describe("startingInput («preço desde»)", () => {
  it("medidas no mínimo e o que vem escolhido", () => {
    expect(startingInput(options, meta, [])).toEqual({
      largura: 1000,
      altura: 800,
      material: "inox",
      acabamento: "lacado",
      motor: true,
    });
  });

  it("sem nada escolhido, o primeiro valor de cada escolha", () => {
    expect(startingInput(options, [], [])).toMatchObject({ material: "ferro", motor: false });
  });

  it("troca o que uma regra deixa de fora, como o configurador", () => {
    const inoxBrushed: Rule = {
      conditions: [{ option: "material", op: "in", values: ["inox"] }],
      effect: { type: "restrict", option: "acabamento", values: ["escovado"] },
      message: "Inox só escovado",
    };
    expect(startingInput(options, meta, [inoxBrushed])).toMatchObject({
      material: "inox",
      acabamento: "escovado",
    });
  });

  it("uma medida obrigatória sem mínimo não tem «desde»", () => {
    const open = options.map((option) =>
      option.key === "largura" ? { ...option, min: null } : option,
    );
    expect(startingInput(open, meta, [])).toBeNull();
  });
});
