import { describe, expect, it } from "vitest";
import { parseDecimal } from "@/lib/money";
import type { ProductOptionDef } from "@/lib/options";
import {
  ALL_COSTS_ZERO,
  calculatePrice,
  NO_COST,
  THOUSANDS_SEPARATOR,
  describeOptionCost,
  type FormulaLine,
  type OptionCost,
  optionCostExpression,
  type OptionCostInfo,
  optionCostLines,
  optionCostSchema,
  optionCostTierSpec,
  PREVIEW_SIZE,
  type PricedItem,
  previewOptionCost,
  readOptionCost,
  safeOptionCostExpression,
  valuePriceSchema,
} from "@/lib/pricing";
import type { PricingModel } from "@/server/catalog/formula";
import { checkPricingModel, modelItemCodes } from "@/server/catalog/version-check";

// Cor do portão (números fictícios): até 15 m² 80 €, até 30 m² 140 €, acima 200 €; sem medidas 50 €.
const ral9016: OptionCost = {
  bands: [
    { upTo: "15", cost: "80" },
    { upTo: "30", cost: "140" },
  ],
  above: "200",
  flat: "50",
};
const ral7016: OptionCost = { ...ral9016, flat: null };
// Cor só para produtos sem medidas (caixas de correio): 30 €.
const flatOnly: OptionCost = { bands: [], above: null, flat: "30" };

const colourCosts = (margin: string | null, cost: OptionCost = ral9016): OptionCostInfo => ({
  key: "cor",
  name: "Cor do portão",
  margin,
  values: [{ key: "ral_9016", label: "RAL 9016", cost }],
});

const width: ProductOptionDef = {
  key: "largura",
  type: "dimension",
  var: "L",
  required: true,
  min: 2000,
  max: 8000,
  step: 10,
};
const height: ProductOptionDef = {
  key: "altura",
  type: "dimension",
  var: "H",
  required: true,
  min: 1000,
  max: 2550,
  step: 10,
};
const colour: ProductOptionDef = {
  key: "cor",
  type: "choice",
  required: true,
  values: [{ key: "ral_9016" }, { key: "preto" }],
};

const tube: PricedItem = {
  code: "TUBO40",
  name: "Tubo 40x40",
  unitCost: parseDecimal("4"),
  margin: parseDecimal("0.30"),
};
const tubeLine: FormulaLine = {
  label: "Quadro",
  kind: "material",
  quantityExpr: "10",
  unit: "m",
  item: tube,
};

describe("optionCostSchema", () => {
  it("aceita vírgula, devolve decimais com ponto e o valor sem medidas vazio como null", () => {
    const parsed = optionCostSchema.parse({
      bands: [
        { upTo: "10,5", cost: "80" },
        { upTo: "20", cost: "140,25" },
      ],
      above: "200",
      flat: " ",
    });
    expect(parsed).toEqual({
      bands: [
        { upTo: "10.5", cost: "80" },
        { upTo: "20", cost: "140.25" },
      ],
      above: "200",
      flat: null,
    });
    expect(optionCostSchema.parse({ ...parsed, flat: "12,5" }).flat).toBe("12.5");
    expect(optionCostSchema.parse({ ...parsed, flat: "0" }).flat).toBe("0");
  });

  it("recusa escalões a descer, custos em falta, tudo a zero e valor sem medidas inválido", () => {
    const messages = (input: unknown) => {
      const result = optionCostSchema.safeParse(input);
      return result.success ? [] : result.error.issues.map((issue) => issue.message);
    };
    expect(
      messages({
        bands: [
          { upTo: "20", cost: "80" },
          { upTo: "10", cost: "140" },
        ],
        above: "200",
      }),
    ).toEqual(["Os escalões têm de subir: 10 m² aparece depois de 20 m²"]);
    expect(messages({ bands: [{ upTo: "10", cost: "" }], above: "200" })).toEqual([
      "Escreva um valor em € em cada escalão (ex.: 80 ou 12,50)",
    ]);
    expect(messages({ bands: [{ upTo: "10", cost: "0" }], above: "0" })).toEqual([ALL_COSTS_ZERO]);
    expect(messages({ bands: [], above: "1" })).toEqual(["Escreva pelo menos um escalão"]);
    expect(messages({ bands: [{ upTo: "10", cost: "1" }], above: "1", flat: "abc" })).toEqual([
      "Escreva o valor para produtos sem medidas em € (ex.: 50 ou 12,50) ou deixe vazio",
    ]);
    // O erro do custo fica no campo do custo (não no da «quantidade» do construtor).
    const result = optionCostSchema.safeParse({ bands: [{ upTo: "10", cost: "x" }], above: "1" });
    expect(result.success ? null : result.error.issues[0]!.path).toEqual(["bands", 0, "cost"]);
  });

  it("só valor para produtos sem medidas: os escalões podem ficar vazios", () => {
    expect(optionCostSchema.parse({ bands: [], above: "", flat: "30" })).toEqual(flatOnly);
    expect(optionCostSchema.parse({ flat: "30" })).toEqual(flatOnly);
    // Escalões a zero com valor sem medidas: grátis com medidas, 30 € sem medidas.
    expect(
      optionCostSchema.parse({ bands: [{ upTo: "10", cost: "0" }], above: "0", flat: "30" }),
    ).toEqual({ bands: [{ upTo: "10", cost: "0" }], above: "0", flat: "30" });
  });

  it("sem escalões e sem valor sem medidas (ou a zero): recusa", () => {
    const messages = (input: unknown) => {
      const result = optionCostSchema.safeParse(input);
      return result.success ? [] : result.error.issues.map((issue) => issue.message);
    };
    expect(messages({ bands: [], above: "" })).toEqual([NO_COST]);
    expect(messages({ bands: [], flat: "0" })).toEqual([
      "O valor para produtos sem medidas é o único custo e não pode ser zero: escolha «Sem custo extra»",
    ]);
    expect(messages({ bands: [{ upTo: "10", cost: "0" }], above: "0", flat: "0" })).toEqual([
      ALL_COSTS_ZERO,
    ]);
  });

  it("zeros: uma regra só (zero isolado válido, tudo a zero recusado)", () => {
    // Escalões com custo e 0 sem medidas: grátis nos produtos sem medidas.
    expect(
      optionCostSchema.parse({ bands: [{ upTo: "10", cost: "80" }], above: "120", flat: "0" }),
    ).toEqual({ bands: [{ upTo: "10", cost: "80" }], above: "120", flat: "0" });
    // Escalões a zero e valor sem medidas: grátis com medidas.
    expect(
      optionCostSchema.safeParse({ bands: [{ upTo: "10", cost: "0" }], above: "0", flat: "5" })
        .success,
    ).toBe(true);
    // Tudo a zero, com ou sem escalões: recusado.
    expect(optionCostSchema.safeParse({ bands: [], flat: "0" }).success).toBe(false);
    expect(
      optionCostSchema.safeParse({ bands: [{ upTo: "10", cost: "0" }], above: "0", flat: "0" })
        .success,
    ).toBe(false);
  });

  it("o erro do «até» fala de m², o do custo fala de €", () => {
    const issues = (input: unknown) => {
      const result = optionCostSchema.safeParse(input);
      return result.success
        ? []
        : result.error.issues.map((issue) => [issue.path.join("."), issue.message]);
    };
    expect(issues({ bands: [{ upTo: "", cost: "80" }], above: "120" })).toEqual([
      ["bands.0.upTo", "Escreva até quantos m² vai cada escalão (ex.: 10 ou 12,5)"],
    ]);
    expect(issues({ bands: [{ upTo: "10 m2", cost: "80" }], above: "120" })).toEqual([
      ["bands.0.upTo", "Escreva até quantos m² vai cada escalão (ex.: 10 ou 12,5)"],
    ]);
    expect(issues({ bands: [{ upTo: "10", cost: "" }], above: "120" })).toEqual([
      ["bands.0.cost", "Escreva um valor em € em cada escalão (ex.: 80 ou 12,50)"],
    ]);
  });

  it("recusa o separador de milhares («1.500» não é 1,5 €)", () => {
    const issues = (input: unknown) => {
      const result = optionCostSchema.safeParse(input);
      return result.success
        ? []
        : result.error.issues.map((issue) => [issue.path.join("."), issue.message]);
    };
    expect(issues({ bands: [{ upTo: "10", cost: "1.500" }], above: "2.000" })).toEqual([
      ["bands.0.cost", THOUSANDS_SEPARATOR],
      ["above", THOUSANDS_SEPARATOR],
    ]);
    expect(issues({ bands: [{ upTo: "1.000", cost: "80" }], above: "120" })).toEqual([
      ["bands.0.upTo", THOUSANDS_SEPARATOR],
    ]);
    expect(issues({ bands: [], flat: "1.200" })).toEqual([["flat", THOUSANDS_SEPARATOR]]);
    // Decimais com ponto continuam a valer.
    expect(
      optionCostSchema.parse({
        bands: [{ upTo: "0.125", cost: "1.5" }],
        above: "1500",
        flat: "1,500",
      }),
    ).toEqual({ bands: [{ upTo: "0.125", cost: "1.5" }], above: "1500", flat: "1.5" });
  });

  it("tipos errados dão mensagens em português", () => {
    const messages = (input: unknown) => {
      const result = optionCostSchema.safeParse(input);
      return result.success ? [] : result.error.issues.map((issue) => issue.message);
    };
    expect(messages(null)).toEqual(["Preço da opção inválido"]);
    expect(messages({ bands: [], flat: 50 })).toEqual([
      "Escreva o valor para produtos sem medidas em €",
    ]);
    expect(messages({ bands: [{ upTo: 10, cost: "1" }], above: "1" })).toEqual([
      "Escreva o «até» de cada escalão em m²",
    ]);
  });
});

describe("leitura do custo gravado", () => {
  it("um jsonb estragado fica null em vez de rebentar", () => {
    expect(readOptionCost(ral9016)).toEqual(ral9016);
    expect(readOptionCost({ bands: [{ upTo: "10" }], above: "1" })).toBeNull();
    expect(readOptionCost("lixo")).toBeNull();
    // Mesmo sem passar pela leitura, a expressão não lança.
    expect(safeOptionCostExpression({ bands: [] } as unknown as OptionCost, false)).toBeNull();
    expect(safeOptionCostExpression(null, true)).toBeNull();
  });

  it("os escalões no formato do construtor", () => {
    expect(optionCostTierSpec(ral9016)).toEqual({
      mode: "tiers",
      basis: "area",
      bands: [
        { upTo: "15", quantity: "80" },
        { upTo: "30", quantity: "140" },
      ],
      above: "200",
    });
  });
});

describe("optionCostExpression", () => {
  it("com medidas: escalões de L × H", () => {
    expect(optionCostExpression(ral9016, true)).toBe("escaloes(L * H; 15; 80; 30; 140; 200)");
  });

  it("sem medidas: o valor fixo; sem valor fixo, null", () => {
    expect(optionCostExpression(ral9016, false)).toBe("50");
    expect(optionCostExpression({ ...ral9016, flat: "12.5" }, false)).toBe("12,5");
    expect(optionCostExpression(ral7016, false)).toBeNull();
  });

  it("só valor sem medidas: com medidas não há preço; sem medidas, o valor fixo", () => {
    expect(optionCostExpression(flatOnly, true)).toBeNull();
    expect(optionCostExpression(flatOnly, false)).toBe("30");
    expect(describeOptionCost(flatOnly)).toBe("sem medidas 30 €");
  });

  it("descreve o preço para o Bruno", () => {
    expect(describeOptionCost(ral9016)).toBe(
      "até 15 m² 80 €; até 30 m² 140 €; acima 200 €; sem medidas 50 €",
    );
    expect(describeOptionCost(ral7016)).toBe("até 15 m² 80 €; até 30 m² 140 €; acima 200 €");
  });
});

describe("linha da opção no motor de preços", () => {
  const price = (
    values: Record<string, number | string>,
    options: { costs?: OptionCostInfo[]; hasMeasures?: boolean; withTube?: boolean } = {},
  ) => {
    const hasMeasures = options.hasMeasures ?? true;
    return calculatePrice({
      options: hasMeasures ? [width, height, colour] : [colour],
      values,
      lines: [
        ...(options.withTube ? [tubeLine] : []),
        ...optionCostLines(options.costs ?? [colourCosts("0.35")], hasMeasures),
      ],
      consumablesRate: parseDecimal("0.10"),
    });
  };

  it("4000 × 2550 = 10,2 m², «até 15 m² 80 €» e margem 35 % → 108,00 €", () => {
    const result = price({ largura: 4000, altura: 2550, cor: "ral_9016" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.netCents).toBe(10_800);
    expect(result.lines).toEqual([
      {
        label: "Cor do portão: RAL 9016",
        kind: "option",
        unit: "€",
        quantity: "80.00000000",
        itemCode: "",
        itemName: "Cor do portão",
        unitCost: "1.00000000",
        margin: "0.35000000",
        costCents: 8_000,
        priceCents: 10_800,
      },
    ]);
  });

  it("o «até» é inclusivo: 15 m² ainda é 80 €; um pouco mais já é 140 €", () => {
    const at = (altura: number) => {
      const result = price({ largura: 5000, altura, cor: "ral_9016" });
      return result.ok ? result.lines[0]!.costCents : null;
    };
    expect(at(3000)).toBe(8_000);
    expect(at(3010)).toBe(14_000);
  });

  it("acima do último escalão", () => {
    const result = price({ largura: 8000, altura: 4000, cor: "ral_9016" });
    expect(result.ok && result.lines[0]!.costCents).toBe(20_000);
  });

  it("outro valor escolhido: a linha não conta", () => {
    const result = price({ largura: 4000, altura: 2550, cor: "preto" });
    expect(result.ok && result.lines).toEqual([]);
  });

  it("sem medidas: usa o valor fixo (50 € + 35 % = 67,50 €)", () => {
    const result = price({ cor: "ral_9016" }, { hasMeasures: false });
    expect(result.ok && result.netCents).toBe(6_750);
  });

  it("sem medidas e sem valor fixo: recusa o preço em vez de o dar sem a cor", () => {
    const result = price(
      { cor: "ral_9016" },
      { hasMeasures: false, costs: [colourCosts("0.35", ral7016)] },
    );
    expect(result).toEqual({
      ok: false,
      errors: [
        {
          code: "unavailable",
          source: "Cor do portão: RAL 9016",
          message: "Este valor não tem preço para este produto",
        },
      ],
    });
  });

  it("margem da opção por decidir: não há preço", () => {
    const result = price(
      { largura: 4000, altura: 2550, cor: "ral_9016" },
      {
        costs: [colourCosts(null)],
      },
    );
    expect(result.ok).toBe(false);
    expect(!result.ok && result.errors[0]!.code).toBe("margin_undefined");
  });

  it("os consumíveis só contam os materiais, não a cor", () => {
    const result = price({ largura: 4000, altura: 2550, cor: "ral_9016" }, { withTube: true });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // Tubo: 10 m × 4 € = 40 €; consumíveis 10 % = 4 € (+30 % = 5,20 €); cor 108 €.
    expect(result.consumables).toEqual({ rate: "0.10000000", costCents: 400, priceCents: 520 });
    expect(result.netCents).toBe(5_200 + 520 + 10_800);
  });
});

// ── Bloqueios da publicação ──────────────────────────────────────────────────

function model(
  partial: {
    options?: ProductOptionDef[];
    costs?: OptionCostInfo[];
    hasMeasures?: boolean;
    lines?: FormulaLine[];
    valueComponents?: Record<string, Record<string, PricedItem>>;
    rules?: PricingModel["rules"];
  } = {},
) {
  const hasMeasures = partial.hasMeasures ?? true;
  const options = partial.options ?? (hasMeasures ? [width, height, colour] : [colour]);
  const costs = partial.costs ?? [colourCosts("0.35")];
  const pricing: PricingModel = {
    input: {
      options,
      variables: [],
      lines: [...(partial.lines ?? [tubeLine]), ...optionCostLines(costs, hasMeasures)],
      valueComponents: partial.valueComponents ?? {},
      consumablesRate: parseDecimal("0"),
    },
    rules: partial.rules ?? [],
    meta: options.map((option) => ({
      key: option.key,
      name: option.key,
      type: option.type,
      unit: null,
      values: (option.values ?? []).map((value, index) => ({
        key: value.key,
        label: value.key,
        isDefault: index === 0,
      })),
      defaultValue: null,
    })),
    hasMeasures,
    optionCosts: costs,
  };
  return pricing;
}

const check = (pricing: PricingModel) =>
  checkPricingModel({
    model: pricing,
    product: { name: "Portão", categoryId: "c", imageUrl: "/img.jpg" },
    productRules: [],
    libraryRules: [],
  });
const blocking = (pricing: PricingModel) =>
  check(pricing)
    .filter((issue) => issue.blocking)
    .map((issue) => issue.message);

describe("checkPricingModel: opções com preço próprio", () => {
  it("portão completo: nada bloqueia", () => {
    expect(blocking(model())).toEqual([]);
  });

  it("com medidas, a versão tem de ter a largura (L) e a altura (H)", () => {
    const issues = check(model({ options: [width, colour] }));
    const measures = issues.find((issue) => issue.where.kind === "measures");
    expect(measures).toMatchObject({
      blocking: true,
      message: "O produto leva largura e altura, mas falta a altura (H)",
      where: { kind: "measures", missing: ["H"] },
    });
    // A linha gerada da cor (que usa L × H) não repete o problema.
    expect(issues.filter((issue) => issue.where.kind === "line")).toEqual([]);
    expect(blocking(model({ options: [colour] }))).toContain(
      "O produto leva largura e altura, mas falta a largura (L) e a altura (H)",
    );
  });

  it("opção com valores com preço e sem margem bloqueia (uma vez, na opção)", () => {
    const issues = check(model({ costs: [colourCosts(null)] })).filter((issue) => issue.blocking);
    expect(issues).toEqual([
      {
        blocking: true,
        message:
          "A opção Cor do portão tem valores com preço, mas não tem margem: escreva-a na opção",
        where: { kind: "option-cost", key: "cor", name: "Cor do portão", problem: "margin" },
      },
    ]);
  });

  it("sem medidas, um valor sem valor fixo bloqueia", () => {
    expect(blocking(model({ hasMeasures: false, costs: [colourCosts("0.35", ral7016)] }))).toEqual([
      "«Cor do portão: RAL 9016» não tem valor para produtos sem medidas: escreva-o na opção",
    ]);
    expect(blocking(model({ hasMeasures: false }))).toEqual([]);
  });

  it("escalão que nunca se aplica com os limites de L e H: aviso", () => {
    // 2000×1000 a 8000×2550 → 2 a 20,4 m²: o «acima de 30 m²» nunca se aplica.
    const warnings = check(model())
      .filter((issue) => !issue.blocking)
      .map((issue) => issue.message);
    expect(warnings).toEqual([
      "«Cor do portão: RAL 9016»: Com as medidas permitidas a área vai de 2 a 20,4 m²: o escalão «acima de 30 m²» nunca se aplica",
    ]);
  });

  it("só linhas de opções não chegam: a fórmula precisa de linhas de custo", () => {
    const pricing = model();
    pricing.input = { ...pricing.input, lines: pricing.input.lines.slice(1) };
    expect(blocking(pricing)).toEqual(["A fórmula não tem linhas de custo"]);
  });

  it("com medidas, a largura e a altura têm de ser obrigatórias", () => {
    const issues = check(model({ options: [{ ...width, required: false }, height, colour] }));
    expect(issues.filter((issue) => issue.blocking)).toEqual([
      {
        blocking: true,
        message: "A largura (L) tem de ser obrigatória: o preço por m² precisa dela",
        where: { kind: "measures", missing: [], optional: ["L"] },
      },
    ]);
  });

  it("uma regra que pode esconder a altura: aviso", () => {
    const warnings = check(
      model({
        rules: [
          {
            conditions: [{ option: "cor", op: "eq", value: "preto" }],
            effect: { type: "hide", option: "altura" },
          },
        ],
      }),
    ).filter((issue) => !issue.blocking && issue.where.kind === "measures");
    expect(warnings.map((issue) => issue.message)).toEqual([
      "A altura (H) pode ser escondida por uma regra: sem ela o preço por m² não se calcula",
    ]);
  });

  it("só valor sem medidas num produto com medidas: bloqueia (sem preço por m²)", () => {
    expect(blocking(model({ costs: [colourCosts("0.35", flatOnly)] }))).toEqual([
      "«Cor do portão: RAL 9016» só tem valor para produtos sem medidas: escreva os escalões de m² na opção",
    ]);
    expect(blocking(model({ hasMeasures: false, costs: [colourCosts("0.35", flatOnly)] }))).toEqual(
      [],
    );
  });

  it("custo gravado estragado: bloqueia como preço inválido", () => {
    const broken: OptionCostInfo = { ...colourCosts("0.35"), values: [] };
    broken.values.push({ key: "ral_9016", label: "RAL 9016", cost: null });
    expect(blocking(model({ costs: [broken] }))).toEqual([
      "«Cor do portão: RAL 9016» tem um preço inválido: corrija-o na opção",
    ]);
  });

  it("o mesmo valor com dois preços (artigo do ERP ou linha própria) bloqueia", () => {
    const kit: PricedItem = {
      code: "KIT",
      name: "Kit RAL",
      unitCost: parseDecimal("300"),
      margin: parseDecimal("0.2"),
    };
    expect(blocking(model({ valueComponents: { cor: { ral_9016: kit } } }))).toEqual([
      "«Cor do portão: RAL 9016» tem dois preços (o da opção e o artigo Kit RAL): escolha só um",
    ]);
    const paint: FormulaLine = {
      label: "Pintura RAL 9016",
      kind: "material",
      quantityExpr: "1",
      unit: "un.",
      item: tube,
      conditions: [{ option: "cor", op: "in", values: ["ral_9016"] }],
    };
    expect(blocking(model({ lines: [tubeLine, paint] }))).toEqual([
      "«Cor do portão: RAL 9016» tem dois preços (o da opção e a linha de custo «Pintura RAL 9016»): escolha só um",
    ]);
    // Uma linha para várias cores não é um segundo preço deste valor.
    const allColours = {
      ...paint,
      conditions: [{ option: "cor", op: "in" as const, values: ["ral_9016", "preto"] }],
    };
    expect(blocking(model({ lines: [tubeLine, allColours] }))).toEqual([]);
  });

  it("as linhas das opções não têm código do ERP", () => {
    expect(modelItemCodes(model())).toEqual(["TUBO40"]);
  });
});

describe("pré-visualização do preço de um valor (backoffice)", () => {
  it("4 × 2,55 m = 10,2 m², «até 15 m² 80 €» e margem 35 % → custo 80 €, preço 108 €", () => {
    expect(previewOptionCost(ral9016, "0.35", PREVIEW_SIZE)).toEqual({
      ok: true,
      costCents: 8_000,
      priceCents: 10_800,
    });
  });

  it("muda de escalão com o tamanho; o «até» é inclusivo", () => {
    expect(previewOptionCost(ral9016, "0.35", { widthMm: 5000, heightMm: 3000 })).toMatchObject({
      costCents: 8_000,
    });
    expect(previewOptionCost(ral9016, "0.35", { widthMm: 5000, heightMm: 3010 })).toMatchObject({
      costCents: 14_000,
      priceCents: 18_900,
    });
    expect(previewOptionCost(ral9016, "0.35", { widthMm: 8000, heightMm: 4000 })).toMatchObject({
      costCents: 20_000,
    });
  });

  it("sem medidas: o valor fixo; sem ele, não serve", () => {
    expect(previewOptionCost(ral9016, "0.35", null)).toEqual({
      ok: true,
      costCents: 5_000,
      priceCents: 6_750,
    });
    expect(previewOptionCost(ral7016, "0.35", null)).toEqual({ ok: false });
    // Só valor sem medidas: com medidas não tem preço.
    expect(previewOptionCost(flatOnly, "0.35", PREVIEW_SIZE)).toEqual({ ok: false });
  });

  it("sem margem: mostra o custo e o preço fica por saber", () => {
    expect(previewOptionCost(ral9016, null, PREVIEW_SIZE)).toEqual({
      ok: true,
      costCents: 8_000,
      priceCents: null,
    });
  });
});

describe("bloco «Preço» de um valor (valuePriceSchema)", () => {
  const motor = "0b6f5f3e-8a43-4b0e-9c55-2a7c1b2f9e10";

  it("as três escolhas são exclusivas", () => {
    expect(valuePriceSchema.parse({ mode: "none" })).toEqual({ cost: null, materialId: null });
    expect(
      valuePriceSchema.parse({
        mode: "area",
        cost: { bands: [{ upTo: "10", cost: "80" }], above: "120", flat: "50" },
      }),
    ).toEqual({
      cost: { bands: [{ upTo: "10", cost: "80" }], above: "120", flat: "50" },
      materialId: null,
    });
    expect(valuePriceSchema.parse({ mode: "erp", materialId: motor })).toEqual({
      cost: null,
      materialId: motor,
    });
  });

  it("erros em português, no campo certo", () => {
    const issue = (input: unknown) => {
      const result = valuePriceSchema.safeParse(input);
      return result.success ? null : result.error.issues[0];
    };
    expect(issue({ mode: "erp" })).toMatchObject({
      path: ["materialId"],
      message: "Escolha o artigo do ERP",
    });
    expect(issue({ mode: "area", cost: { bands: [], above: "" } })).toMatchObject({
      path: ["cost", "bands"],
      message: NO_COST,
    });
    expect(issue({ mode: "outro" })?.message).toBe("Escolha como se calcula o preço deste valor");
  });
});
