import { describe, expect, it } from "vitest";
import {
  builderExpression,
  calculatePrice,
  describeQuantity,
  linearStartQuantity,
  parseBuilderNumber,
  tierRange,
  tierSpecSchema,
  type TierSpec,
  unusedTiersWarning,
} from "@/lib/pricing";
import { parseDecimal as money } from "@/lib/money";

describe("builderExpression", () => {
  it("uma vez", () => {
    expect(builderExpression({ basis: "one", factor: "1", fixed: "0" })).toBe("1");
    expect(builderExpression({ basis: "one", factor: "2", fixed: "0" })).toBe("2");
  });

  it("por m², metro e perímetro, com fator", () => {
    expect(builderExpression({ basis: "area", factor: "2", fixed: "0" })).toBe("2 * (L * H)");
    expect(builderExpression({ basis: "width", factor: "1", fixed: "0" })).toBe("(L)");
    expect(builderExpression({ basis: "perimeter", factor: "1.5", fixed: "0" })).toBe(
      "1,5 * (2 * (L + H))",
    );
  });

  it("fixo + variável, e só fixo", () => {
    expect(builderExpression({ basis: "area", factor: "2", fixed: "1" })).toBe("1 + 2 * (L * H)");
    expect(builderExpression({ basis: "area", factor: "0", fixed: "0.5" })).toBe("0,5");
  });
});

describe("describeQuantity", () => {
  it("frases para o Bruno", () => {
    expect(describeQuantity({ basis: "one", factor: "1", fixed: "0" }, "un.")).toBe("1 un.");
    expect(describeQuantity({ basis: "area", factor: "2", fixed: "0" }, "m²")).toBe("2 m² por m²");
    expect(describeQuantity({ basis: "area", factor: "2", fixed: "1" }, "h")).toBe(
      "1 h + 2 h por m²",
    );
  });
});

describe("parseBuilderNumber", () => {
  it("vírgula ou ponto; vazio dá o valor de omissão; resto recusa", () => {
    expect(parseBuilderNumber("2,5", "1")).toBe("2.5");
    expect(parseBuilderNumber("", "1")).toBe("1");
    expect(parseBuilderNumber("-1", "1")).toBeNull();
    expect(parseBuilderNumber("abc", "1")).toBeNull();
  });
});

describe("contas do motor com o construtor", () => {
  it("chapa 2 × m² num portão de 3 × 1,5 m", () => {
    const result = calculatePrice({
      options: [
        {
          key: "largura",
          type: "dimension",
          var: "L",
          required: true,
          min: 1000,
          max: 6000,
          step: 10,
        },
        {
          key: "altura",
          type: "dimension",
          var: "H",
          required: true,
          min: 800,
          max: 2200,
          step: 10,
        },
      ],
      values: { largura: 3000, altura: 1500 },
      lines: [
        {
          label: "Chapa",
          kind: "material",
          quantityExpr: builderExpression({ basis: "area", factor: "2", fixed: "0" }),
          unit: "m²",
          item: { code: "CH", name: "Chapa", unitCost: money("10"), margin: money("0.5") },
        },
      ],
      consumablesRate: money("0"),
    });
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    // 2 × 4,5 m² = 9 m² × 10 € = 90 € × 1,5 = 135 €
    expect(result.netCents).toBe(13500);
  });
});

const gateTiers: TierSpec = {
  mode: "tiers",
  basis: "area",
  bands: [
    { upTo: "15", quantity: "2" },
    { upTo: "30", quantity: "5" },
  ],
  above: "8",
};

describe("escalões no construtor", () => {
  it("builderExpression gera a função escaloes", () => {
    expect(builderExpression(gateTiers)).toBe("escaloes(L * H; 15; 2; 30; 5; 8)");
  });

  it("vírgula decimal e outras bases", () => {
    expect(
      builderExpression({
        mode: "tiers",
        basis: "perimeter",
        bands: [{ upTo: "12.5", quantity: "0.75" }],
        above: "1.5",
      }),
    ).toBe("escaloes(2 * (L + H); 12,5; 0,75; 1,5)");
    expect(
      builderExpression({
        mode: "tiers",
        basis: "width",
        bands: [{ upTo: "4", quantity: "2" }],
        above: "4",
      }),
    ).toBe("escaloes(L; 4; 2; 4)");
  });

  it("describeQuantity por escalões", () => {
    expect(describeQuantity(gateTiers, "h")).toBe("2 h até 15 m²; 5 h até 30 m²; 8 h acima");
    expect(
      describeQuantity(
        {
          mode: "tiers",
          basis: "width",
          bands: [
            { upTo: "4", quantity: "2" },
            { upTo: "6", quantity: "3" },
          ],
          above: "4",
        },
        "un.",
      ),
    ).toBe("2 un. até 4 m de largura; 3 un. até 6 m de largura; 4 un. acima");
  });

  it("as linhas lineares (sem mode) ficam iguais", () => {
    expect(builderExpression({ basis: "area", factor: "2", fixed: "1" })).toBe("1 + 2 * (L * H)");
    expect(describeQuantity({ basis: "area", factor: "2", fixed: "1" }, "h")).toBe(
      "1 h + 2 h por m²",
    );
  });
});

describe("tierSpecSchema", () => {
  const raw = (bands: { upTo: string; quantity: string }[], above = "8", basis = "area") => ({
    mode: "tiers",
    basis,
    bands,
    above,
  });
  const firstError = (input: unknown) => {
    const result = tierSpecSchema.safeParse(input);
    return result.success ? null : result.error.issues[0]?.message;
  };

  it("aceita vírgulas e devolve decimais com ponto", () => {
    const result = tierSpecSchema.safeParse(
      raw(
        [
          { upTo: "15", quantity: "2,5" },
          { upTo: " 30,25 ", quantity: "0" },
        ],
        "8,0",
      ),
    );
    expect(result.success && result.data).toEqual({
      mode: "tiers",
      basis: "area",
      bands: [
        { upTo: "15", quantity: "2.5" },
        { upTo: "30.25", quantity: "0" },
      ],
      above: "8",
    });
  });

  it("recusa «até» a descer, repetidos e a zero", () => {
    expect(
      firstError(
        raw([
          { upTo: "40", quantity: "2" },
          { upTo: "30", quantity: "5" },
        ]),
      ),
    ).toBe("Os escalões têm de subir: 30 m² aparece depois de 40 m²");
    expect(
      firstError(
        raw([
          { upTo: "30", quantity: "2" },
          { upTo: "30", quantity: "5" },
        ]),
      ),
    ).toBe("Os escalões têm de subir: 30 m² aparece duas vezes");
    expect(firstError(raw([{ upTo: "0", quantity: "2" }]))).toBe(
      "O «até» de cada escalão tem de ser maior que zero",
    );
  });

  it("recusa negativos, vazios e texto", () => {
    expect(firstError(raw([{ upTo: "15", quantity: "-1" }]))).toBe(
      "Escreva um número em cada escalão (ex.: 2 ou 0,5)",
    );
    expect(firstError(raw([{ upTo: "", quantity: "2" }]))).toBe(
      "Escreva um número em cada escalão (ex.: 2 ou 0,5)",
    );
    expect(firstError(raw([{ upTo: "15", quantity: "2" }], ""))).toBe(
      "Escreva a quantidade acima do último escalão",
    );
  });

  it("recusa 0 e 21 escalões, e a base «uma vez»", () => {
    expect(firstError(raw([]))).toBe("Escreva pelo menos um escalão");
    const many = Array.from({ length: 21 }, (_, i) => ({ upTo: String(i + 1), quantity: "1" }));
    expect(firstError(raw(many))).toBe("No máximo 20 escalões");
    expect(tierSpecSchema.safeParse(raw(many.slice(0, 20))).success).toBe(true);
    expect(firstError(raw([{ upTo: "15", quantity: "2" }], "8", "one"))).toBe(
      "Escolha a base dos escalões: m², largura, altura ou perímetro",
    );
  });
});

describe("tierSpecSchema: zeros, números compridos e limite da fórmula", () => {
  const raw = (bands: { upTo: string; quantity: string }[], above: string, basis = "area") => ({
    mode: "tiers",
    basis,
    bands,
    above,
  });
  const firstError = (input: unknown) => {
    const result = tierSpecSchema.safeParse(input);
    return result.success ? null : result.error.issues[0]?.message;
  };

  it("recusa quantidade 0 em todos os escalões, como o linear; aceita zeros pontuais", () => {
    expect(firstError(raw([{ upTo: "15", quantity: "0" }], "0"))).toBe(
      "A quantidade não pode ser zero em todos os escalões",
    );
    expect(
      firstError(
        raw(
          [
            { upTo: "15", quantity: "0" },
            { upTo: "30", quantity: "0,0" },
          ],
          "0",
        ),
      ),
    ).toBe("A quantidade não pode ser zero em todos os escalões");
    expect(tierSpecSchema.safeParse(raw([{ upTo: "15", quantity: "0" }], "1")).success).toBe(true);
    expect(tierSpecSchema.safeParse(raw([{ upTo: "15", quantity: "2" }], "0")).success).toBe(true);
  });

  it("número bem escrito mas comprido demais: diz o limite", () => {
    const tooLong =
      "Número demasiado comprido: até 6 algarismos antes da vírgula e 4 casas decimais (ex.: 2 ou 0,5)";
    expect(firstError(raw([{ upTo: "15", quantity: "2,12345" }], "1"))).toBe(tooLong);
    expect(firstError(raw([{ upTo: "1234567", quantity: "2" }], "1"))).toBe(tooLong);
    expect(firstError(raw([{ upTo: "15", quantity: "2" }], "1.12345"))).toBe(tooLong);
    // Texto que não é número continua com a mensagem geral.
    expect(firstError(raw([{ upTo: "15", quantity: "abc" }], "1"))).toBe(
      "Escreva um número em cada escalão (ex.: 2 ou 0,5)",
    );
  });

  it("20 escalões no máximo do DECIMAL: recusa com mensagem em vez de rebentar no motor", () => {
    const bands = Array.from({ length: 20 }, (_, i) => ({
      upTo: `${100000 + i},1234`,
      quantity: "99999,1234",
    }));
    const input = raw(bands, "99999,1234", "perimeter");
    expect(firstError(input)).toBe(
      "Escalões a mais ou números demasiado compridos para uma fórmula: junte escalões ou use menos casas decimais",
    );
  });

  it("tudo o que o schema aceita, o builderExpression grava", () => {
    const bands = Array.from({ length: 20 }, (_, i) => ({ upTo: String(i + 1), quantity: "2,5" }));
    const parsed = tierSpecSchema.safeParse(raw(bands, "8", "perimeter"));
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(() => builderExpression(parsed.data)).not.toThrow();
  });
});

describe("linearStartQuantity (passar de linear a escalões)", () => {
  const bounds = { L: { min: 2000, max: 6000 }, H: { min: 1000, max: 5000 } };

  it("com as medidas mínimas: 2 h + 0,5 h × m² a 2 m² → 3 h", () => {
    expect(linearStartQuantity({ basis: "area", factor: "0.5", fixed: "2" }, bounds)).toBe("3");
    expect(linearStartQuantity({ basis: "perimeter", factor: "1", fixed: "0" }, bounds)).toBe("6");
  });

  it("uma vez: fixo + fator, sem depender das medidas", () => {
    expect(
      linearStartQuantity({ basis: "one", factor: "2", fixed: "0" }, { L: null, H: null }),
    ).toBe("2");
  });

  it("sem mínimos conhecidos: a parte fixa ou, sem ela, o fator", () => {
    const none = { L: null, H: null };
    expect(linearStartQuantity({ basis: "area", factor: "0.5", fixed: "2" }, none)).toBe("2");
    expect(linearStartQuantity({ basis: "area", factor: "0.5", fixed: "0" }, none)).toBe("0.5");
  });
});

describe("tierRange e escalões que nunca se aplicam", () => {
  const bounds = {
    L: { min: 2000, max: 6000 },
    H: { min: 1000, max: 5000 },
  };

  it("área com L 2000–6000 e A 1000–5000 → 2–30 m²", () => {
    expect(tierRange("area", bounds)).toEqual({ min: 2, max: 30 });
    expect(tierRange("width", bounds)).toEqual({ min: 2, max: 6 });
    expect(tierRange("perimeter", bounds)).toEqual({ min: 6, max: 22 });
  });

  it("sem a medida ou sem mín./máx. não se sabe", () => {
    expect(tierRange("area", { L: bounds.L, H: null })).toBeNull();
    expect(tierRange("height", { L: null, H: { min: null, max: 2000 } })).toBeNull();
    expect(tierRange("width", { L: bounds.L, H: null })).toEqual({ min: 2, max: 6 });
  });

  it("até 30 m² com máximo de 30 m²: o «acima» nunca se aplica", () => {
    expect(unusedTiersWarning(gateTiers, { min: 2, max: 30 })).toBe(
      "Com as medidas permitidas a área vai de 2 a 30 m²: o escalão «acima de 30 m²» nunca se aplica",
    );
  });

  it("todos se aplicam, ou não se sabe → sem aviso", () => {
    expect(unusedTiersWarning(gateTiers, { min: 2, max: 32 })).toBeNull();
    expect(unusedTiersWarning(gateTiers, null)).toBeNull();
  });

  it("vários escalões fora do intervalo", () => {
    expect(unusedTiersWarning(gateTiers, { min: 31, max: 40 })).toBe(
      "Com as medidas permitidas a área vai de 31 a 40 m²: os escalões «até 15 m²» e «até 30 m²» nunca se aplicam",
    );
    expect(unusedTiersWarning(gateTiers, { min: 16, max: 20 })).toBe(
      "Com as medidas permitidas a área vai de 16 a 20 m²: os escalões «até 15 m²» e «acima de 30 m²» nunca se aplicam",
    );
  });
});
