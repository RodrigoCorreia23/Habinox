import { describe, expect, it } from "vitest";
import { optionsStepData, sampleLabel } from "@/app/admin/produtos/[id]/options-step-data";
import { SAMPLE_HEIGHT_MM, SAMPLE_WIDTH_MM, sampleInput } from "@/app/admin/produtos/preview";
import { parseDecimal } from "@/lib/money";
import type { PricingModel } from "@/server/catalog/formula";
import type { VersionOptionRow } from "@/app/admin/produtos/[id]/options-step-data";

const colour: VersionOptionRow = {
  productOption: { id: "po-cor" },
  option: {
    id: "op-cor",
    name: { pt: "Cor do portão" },
    type: "choice",
    margin: "0.3500",
    productId: null,
  },
  allowed: [
    { optionValueId: "v-9016", isDefault: false, position: 0 },
    { optionValueId: "v-7016", isDefault: true, position: 1 },
  ],
  libraryValues: [
    {
      id: "v-9016",
      label: { pt: "RAL 9016" },
      position: 0,
      cost: { bands: [{ upTo: "15", cost: "80" }], above: "120", flat: "50" },
      materialId: null,
      archivedAt: null,
    },
    {
      id: "v-7016",
      label: { pt: "RAL 7016" },
      position: 1,
      cost: null,
      materialId: null,
      archivedAt: null,
    },
    {
      id: "v-velho",
      label: { pt: "RAL velho" },
      position: 2,
      cost: null,
      materialId: null,
      archivedAt: new Date(),
    },
  ],
};

const library = [
  { id: "op-cor", name: { pt: "Cor do portão" }, type: "choice", values: 3 },
  { id: "op-motor", name: { pt: "Motorização" }, type: "choice", values: 1 },
  { id: "op-led", name: { pt: "Luz LED" }, type: "boolean", values: 0 },
  { id: "op-prof", name: { pt: "Profundidade" }, type: "dimension", values: 0 },
];

describe("passo Cores e opções", () => {
  it("portão de 4 × 2,55 m (10,2 m²): RAL 9016 até 15 m² 80 € com 35 % dá 108 €", () => {
    const { attached } = optionsStepData({
      rows: [colour],
      library,
      articles: [],
      size: { widthMm: 4000, heightMm: 2550 },
    });
    const [option] = attached;
    expect(option).toMatchObject({ name: "Cor do portão", margin: "35", priced: true });
    expect(option!.values.map((value) => [value.label, value.offered, value.isDefault])).toEqual([
      ["RAL 9016", true, false],
      ["RAL 7016", true, true],
      ["RAL velho", false, false],
    ]);
    expect(option!.values[0]!.price).toBe("até 15 m² 80 €; acima 120 €; sem medidas 50 €");
    expect(option!.values[0]!.sample).toMatch(/custo 80,00\s€ → preço 108,00\s€/);
    expect(option!.values[1]).toMatchObject({ price: "sem custo extra", sample: null });
    expect(option!.values[2]!.archived).toBe(true);
  });

  it("acima do último escalão e produto sem medidas usam o valor certo", () => {
    const big = optionsStepData({
      rows: [colour],
      library,
      articles: [],
      size: { widthMm: 8000, heightMm: 2500 },
    });
    expect(big.attached[0]!.values[0]!.sample).toMatch(/custo 120,00\s€ → preço 162,00\s€/);
    const flat = optionsStepData({ rows: [colour], library, articles: [], size: null });
    expect(flat.attached[0]!.values[0]!.sample).toMatch(/custo 50,00\s€ → preço 67,50\s€/);
  });

  it("sem valor fixo num produto sem medidas: aviso no valor oferecido", () => {
    const row = structuredClone(colour);
    row.libraryValues[0]!.cost = { bands: [{ upTo: "15", cost: "80" }], above: "120", flat: null };
    const { attached } = optionsStepData({ rows: [row], library, articles: [], size: null });
    expect(attached[0]!.values[0]).toMatchObject({ sampleProblem: true });
    expect(attached[0]!.values[0]!.sample).toContain("sem valor para produtos sem medidas");
  });

  it("sem margem na opção: mostra o custo e que falta a margem", () => {
    const row = { ...colour, option: { ...colour.option, margin: null } };
    const { attached } = optionsStepData({
      rows: [row],
      library,
      articles: [],
      size: { widthMm: 4000, heightMm: 2500 },
    });
    expect(attached[0]!.margin).toBeNull();
    expect(attached[0]!.values[0]!.sample).toMatch(/custo 80,00\s€ · falta a margem/);
  });

  it("só se juntam escolhas e sim/não da biblioteca que o produto ainda não usa", () => {
    const { available } = optionsStepData({ rows: [colour], library, articles: [], size: null });
    expect(available).toEqual([
      { id: "op-motor", label: "Motorização", hint: "Escolha · 1 valor" },
      { id: "op-led", label: "Luz LED", hint: "Sim/não · sem preço" },
    ]);
  });

  it("divisão antiga do produto: não diz «da biblioteca» nem «sem custo extra»", () => {
    const own = { ...colour, option: { ...colour.option, productId: "produto-1" } };
    const { attached } = optionsStepData({ rows: [own], library, articles: [], size: null });
    expect(attached[0]!.own).toBe(true);
    expect(attached[0]!.values[1]!.price).toBe("custo nas linhas do Avançado");
    const library_ = optionsStepData({ rows: [colour], library, articles: [], size: null });
    expect(library_.attached[0]!.own).toBe(false);
  });

  it("rótulo do tamanho de exemplo", () => {
    expect(sampleLabel({ widthMm: 4000, heightMm: 2500 })).toBe(
      "tamanho de exemplo, 4 × 2,5 m (10 m²)",
    );
    expect(sampleLabel(null)).toBe("produto sem medidas");
  });
});

describe("preço de exemplo antes dos limites", () => {
  it("a largura e a altura sem limites valem 4 × 2,5 m", () => {
    const model: PricingModel = {
      input: {
        options: [
          { key: "largura", type: "dimension", var: "L", required: true },
          { key: "altura", type: "dimension", var: "H", required: true },
          { key: "prof", type: "dimension", var: "P", required: true },
        ],
        variables: [],
        lines: [],
        valueComponents: {},
        consumablesRate: parseDecimal("0"),
      },
      rules: [],
      meta: [],
      hasMeasures: true,
      optionCosts: [],
    };
    expect(sampleInput(model)).toEqual({
      largura: String(SAMPLE_WIDTH_MM),
      altura: String(SAMPLE_HEIGHT_MM),
      prof: "1000",
    });
  });

  it("com limites escritos vale o meio do intervalo, no passo (1000–8000 × 1000–5000 → 4,5 × 3 m)", () => {
    const model: PricingModel = {
      input: {
        options: [
          {
            key: "largura",
            type: "dimension",
            var: "L",
            required: true,
            min: 1000,
            max: 8000,
            step: 10,
          },
          {
            key: "altura",
            type: "dimension",
            var: "H",
            required: true,
            min: 1000,
            max: 5000,
            step: 10,
          },
          {
            key: "passo",
            type: "dimension",
            var: "P",
            required: true,
            min: 0,
            max: 1000,
            step: 300,
          },
        ],
        variables: [],
        lines: [],
        valueComponents: {},
        consumablesRate: parseDecimal("0"),
      },
      rules: [],
      meta: [],
      hasMeasures: true,
      optionCosts: [],
    };
    expect(sampleInput(model)).toEqual({ largura: "4500", altura: "3000", passo: "600" });
  });
});
