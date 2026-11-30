import { describe, expect, it } from "vitest";
import {
  blockedMessage,
  gateStep,
  parseStep,
  problemStep,
  resolveStep,
  resumeStep,
  type StepContent,
  stepParam,
  stepStatus,
  wizardProgress,
} from "@/app/admin/produtos/[id]/wizard";
import { parseDecimal } from "@/lib/money";
import type { ProductOptionDef, Rule } from "@/lib/options";
import type { FormulaLine, PricedItem } from "@/lib/pricing";
import type { OptionMeta, PricingModel } from "@/server/catalog/formula";
import { checkPricingModel, type ModelCheckInput } from "@/server/catalog/version-check";

// ── Produtos de ensaio ──────────────────────────────────────────────────────

const sector: PricedItem = {
  code: "Serralharia",
  name: "Serralharia",
  unitCost: parseDecimal("23.50"),
  margin: parseDecimal("0.35"),
};
const tube: PricedItem = {
  code: "TUBO40",
  name: "Tubo 40x40",
  unitCost: parseDecimal("4.20"),
  margin: parseDecimal("0.30"),
};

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
  max: 2500,
  step: 10,
};
const colour: ProductOptionDef = {
  key: "cor",
  type: "choice",
  required: true,
  values: [{ key: "preto" }, { key: "cinza" }],
};

const labourLine: FormulaLine = {
  label: "Fabrico",
  kind: "labour",
  quantityExpr: "escaloes(L * H; 15; 2; 30; 5; 8)",
  unit: "h",
  item: sector,
};
const tubeLine: FormulaLine = {
  label: "Quadro",
  kind: "material",
  quantityExpr: "2 * L + 2 * H",
  unit: "m",
  item: tube,
};

// Produto de tamanho único (caixa de correio): quantidades fixas, sem L nem H.
const fixedTube: FormulaLine = { ...tubeLine, quantityExpr: "3" };
const fixedLabour: FormulaLine = { ...labourLine, quantityExpr: "1.5" };

function meta(option: ProductOptionDef): OptionMeta {
  return {
    key: option.key,
    name: option.key.charAt(0).toUpperCase() + option.key.slice(1),
    type: option.type,
    unit: option.type === "dimension" ? "mm" : null,
    values: (option.values ?? []).map((value, index) => ({
      key: value.key,
      label: value.key,
      isDefault: index === 0,
    })),
    defaultValue: null,
  };
}

function product(
  partial: {
    options?: ProductOptionDef[];
    lines?: FormulaLine[];
    variables?: { name: string; expr: string }[];
    valueComponents?: PricingModel["input"]["valueComponents"];
    productRules?: Rule[];
    imageUrl?: string | null;
    name?: string;
  } = {},
): ModelCheckInput {
  const options = partial.options ?? [width, height, colour];
  const model: PricingModel = {
    input: {
      options,
      variables: partial.variables ?? [],
      lines: partial.lines ?? [labourLine, tubeLine],
      valueComponents: partial.valueComponents ?? {},
      consumablesRate: parseDecimal("0"),
    },
    rules: partial.productRules ?? [],
    meta: options.map(meta),
    // Os produtos de ensaio sem L e H são de tamanho único (sem medidas).
    hasMeasures: (["L", "H"] as const).every((v) => options.some((option) => option.var === v)),
    optionCosts: [],
  };
  return {
    model,
    product: {
      name: partial.name ?? "Portão de correr lacado",
      categoryId: "c0ffee00-0000-4000-8000-000000000000",
      imageUrl: partial.imageUrl === undefined ? "/img/portao.jpg" : partial.imageUrl,
    },
    productRules: partial.productRules ?? [],
    libraryRules: [],
  };
}

const progressOf = (input: ModelCheckInput, content?: StepContent) =>
  wizardProgress({ issues: checkPricingModel(input), editable: true, content });

/** O que cada passo tem, como o WizardView calcula a partir do modelo. */
function contentOf(input: ModelCheckInput): StepContent {
  const { options, lines } = input.model.input;
  const side = (v: string) => options.find((o) => o.type === "dimension" && o.var === v);
  return {
    2: lines.some((line) => line.kind !== "labour" && line.kind !== "option"),
    3: lines.some((line) => line.kind === "labour"),
    4: options.some((option) => option.type === "choice" || option.type === "boolean"),
    5:
      !input.model.hasMeasures ||
      ["L", "H"].every((v) => side(v)?.min != null && side(v)?.max != null),
  };
}

// Produto acabado de criar com «leva largura e altura»: L e H sem limites.
const newWidth: ProductOptionDef = { ...width, min: null, max: null };
const newHeight: ProductOptionDef = { ...height, min: null, max: null };

// ── Casos do plano (secção 6) ───────────────────────────────────────────────

describe("wizardProgress", () => {
  it("produto completo: chega ao passo 6 com todos os passos feitos", () => {
    const progress = progressOf(product());
    expect(progress.reachable).toBe(6);
    expect(progress.steps.every((step) => step.complete && !step.locked)).toBe(true);
  });

  it("só nome e categoria: o passo 3 pede uma linha de custo e fecha as opções", () => {
    const progress = progressOf(product({ options: [], lines: [] }));
    expect(progress.reachable).toBe(3);
    expect(progress.steps.slice(0, 2).every((step) => step.complete)).toBe(true);
    expect(progress.steps[2]!.missing).toEqual(["uma linha de custo (material ou mão de obra)"]);
    expect(progress.steps.slice(3).every((step) => step.locked)).toBe(true);
  });

  it("com largura e altura e sem linhas de custo: os passos 4 a 6 ficam fechados", () => {
    const progress = progressOf(product({ options: [newWidth, newHeight], lines: [] }));
    expect(progress.reachable).toBe(3);
    expect(progress.steps[2]!.missing).toEqual(["uma linha de custo (material ou mão de obra)"]);
    expect(progress.steps.slice(3).every((step) => step.locked)).toBe(true);
  });

  it("com linhas e sem limites na largura e na altura: o passo 6 fica fechado no 5", () => {
    const progress = progressOf(product({ options: [newWidth, newHeight, colour] }));
    expect(progress.reachable).toBe(5);
    expect(progress.steps[4]!.missing).toEqual(["os limites de Largura", "os limites de Altura"]);
    expect(progress.steps[5]!.locked).toBe(true);
  });

  it("sem medidas e sem opções: o passo 4 deixa avançar e o 5 pede uma opção ou uma medida", () => {
    const progress = progressOf(product({ options: [], lines: [fixedTube] }));
    expect(progress.reachable).toBe(5);
    expect(progress.steps[3]!.complete).toBe(true);
    expect(progress.steps[4]!.missing).toEqual([
      "uma opção (passo 4) ou uma medida: o produto não leva largura e altura",
    ]);
    expect(progress.steps[5]!.locked).toBe(true);
  });

  it("só escolhas, sem medidas (tamanho único): nada bloqueia", () => {
    const progress = progressOf(product({ options: [colour], lines: [fixedTube] }));
    expect(progress.reachable).toBe(6);
  });

  it("Altura 1000–2505 de 10 em 10: fica no passo 5", () => {
    const progress = progressOf(product({ options: [width, { ...height, max: 2505 }, colour] }));
    expect(progress.reachable).toBe(5);
    expect(progress.steps[4]!.missing).toEqual(["corrigir Altura"]);
    expect(progress.steps[4]!.blocking[0]!.message).toContain("o último valor aceite é 2500");
    expect(progress.steps[5]!.locked).toBe(true);
  });

  it("escolha sem valores: fica no passo 4", () => {
    const progress = progressOf(product({ options: [width, height, { ...colour, values: [] }] }));
    expect(progress.reachable).toBe(4);
    expect(progress.steps[3]!.missing).toEqual(["valores em Cor"]);
  });

  it("zero linhas de custo: fica no passo 3", () => {
    expect(progressOf(product({ lines: [] })).reachable).toBe(3);
  });

  it("margem por decidir: só pesa no passo 6, e corrige-se no passo da linha", () => {
    const progress = progressOf(
      product({ lines: [{ ...labourLine, item: { ...sector, margin: null } }, tubeLine] }),
    );
    expect(progress.reachable).toBe(6);
    expect(progress.steps[5]!.complete).toBe(false);
    expect(progress.steps[5]!.missing).toEqual(["a margem de Serralharia"]);
    expect(problemStep(progress.steps[5]!.blocking[0]!.where)).toBe(3);
  });

  it("imagem em falta: aviso, não bloqueia", () => {
    const issues = checkPricingModel(product({ imageUrl: null }));
    expect(issues.some((issue) => !issue.blocking && issue.message.includes("imagem"))).toBe(true);
    expect(wizardProgress({ issues, editable: true }).reachable).toBe(6);
    expect(wizardProgress({ issues, editable: true }).steps[5]!.complete).toBe(true);
  });

  it("linha de material com erro fica no 2; de mão de obra, no 3", () => {
    const broken = { quantityExpr: "2 * X" };
    expect(progressOf(product({ lines: [labourLine, { ...tubeLine, ...broken }] })).reachable).toBe(
      2,
    );
    expect(progressOf(product({ lines: [{ ...labourLine, ...broken }, tubeLine] })).reachable).toBe(
      3,
    );
  });

  it("produto publicado sem rascunho: tudo à vista", () => {
    const progress = wizardProgress({
      issues: checkPricingModel(product({ lines: [] })),
      editable: false,
    });
    expect(progress.reachable).toBe(6);
    expect(progress.steps.some((step) => step.locked)).toBe(false);
  });
});

describe("margens por decidir", () => {
  it("o mesmo artigo em duas linhas conta duas vezes; a mensagem não repete o nome", () => {
    const noMargin = { ...tube, margin: null };
    const issues = checkPricingModel(
      product({
        lines: [
          { ...tubeLine, item: noMargin },
          labourLine,
          { ...tubeLine, label: "Preto", item: noMargin },
        ],
      }),
    );
    const margin = issues.find((issue) => issue.where.kind === "margin")!;
    expect(margin.message).toBe("Margem por decidir em: Tubo 40x40");
    expect(margin.where).toEqual({
      kind: "margin",
      items: [
        { name: "Tubo 40x40", lineIndex: 0, lineKind: "material" },
        { name: "Tubo 40x40", lineIndex: 2, lineKind: "material" },
      ],
    });
    expect(missingOf(issues)).toEqual(["2 margens"]);
  });
});

const missingOf = (issues: ReturnType<typeof checkPricingModel>) =>
  wizardProgress({ issues, editable: true }).steps[5]!.missing;

describe("resumeStep e stepStatus", () => {
  it("produto acabado de criar (com largura e altura): retoma nos materiais, por fazer", () => {
    const input = product({ options: [newWidth, newHeight], lines: [] });
    const progress = progressOf(input, contentOf(input));
    expect(resumeStep(progress)).toBe(2);
    expect(stepStatus(progress.steps[0]!, true)).toBe("done");
    expect(stepStatus(progress.steps[1]!, true)).toBe("todo");
    expect(stepStatus(progress.steps[2]!, true)).toBe("current");
  });

  it("com materiais e sem mão de obra: retoma na mão de obra, não salta para as opções", () => {
    const input = product({ options: [newWidth, newHeight], lines: [tubeLine] });
    const progress = progressOf(input, contentOf(input));
    expect(progress.reachable).toBe(5);
    expect(resumeStep(progress)).toBe(3);
    expect(progress.steps.slice(1, 5).map((step) => stepStatus(step, true))).toEqual([
      "done",
      "todo",
      "todo",
      "current",
    ]);
  });

  it("com custos e opções, sem limites: retoma nas medidas", () => {
    const input = product({ options: [newWidth, newHeight, colour] });
    const progress = progressOf(input, contentOf(input));
    expect(resumeStep(progress)).toBe(5);
  });

  it("um passo vazio antes de outros com conteúdo não volta a abrir", () => {
    // Caixa de correio: sem medidas, sem mão de obra, com cor.
    const input = product({ options: [colour], lines: [fixedTube] });
    const progress = progressOf(input, contentOf(input));
    expect(resumeStep(progress)).toBe(6);
    expect(stepStatus(progress.steps[2]!, true)).toBe("todo");
    // Sem medidas, o passo 5 não tem nada a fazer: conta como feito.
    expect(stepStatus(progress.steps[4]!, true)).toBe("done");
  });

  it("nunca passa do primeiro passo por completar", () => {
    const input = product({ options: [width, { ...height, max: 2505 }, colour] });
    const progress = progressOf(input, contentOf(input));
    expect(resumeStep(progress)).toBe(5);
    expect(stepStatus(progress.steps[4]!, true)).toBe("problem");
  });

  it("o passo 6 só fica feito ao publicar; publicado sem rascunho, tudo feito", () => {
    const input = product();
    const progress = progressOf(input, contentOf(input));
    expect(stepStatus(progress.steps[5]!, true)).toBe("current");
    const readOnly = wizardProgress({ issues: [], editable: false, content: contentOf(input) });
    expect(readOnly.steps.every((step) => stepStatus(step, false) === "done")).toBe(true);
  });
});

describe("resolveStep e blockedMessage", () => {
  it("pedir um passo à frente do possível volta ao primeiro por completar", () => {
    const progress = progressOf(product({ options: [newWidth, newHeight], lines: [] }));
    expect(resolveStep(5, progress)).toEqual({ step: 3, blockedFrom: 5 });
    expect(resolveStep(1, progress)).toEqual({ step: 1, blockedFrom: null });
    expect(blockedMessage(4, progress)).toBe(
      "Para chegar a Cores e opções, complete primeiro: Mão de obra",
    );
    expect(blockedMessage(6, progress)).toBe(
      "Para chegar a Rever e publicar, complete primeiro: Mão de obra, Medidas",
    );
  });
});

describe("stepParam", () => {
  it("aceita 1 a 6 e trata o resto como 1", () => {
    expect(stepParam.parse("3")).toBe(3);
    expect(stepParam.parse("abc")).toBe(1);
    expect(stepParam.parse("0")).toBe(1);
    expect(stepParam.parse("9")).toBe(1);
    expect(stepParam.parse(undefined)).toBe(1);
    expect(parseStep(["4", "5"])).toBe(4);
  });
});

// ── Invariante: o assistente nunca é mais exigente do que a publicação ────────

describe("paridade com o checkVersion", () => {
  // Bloqueios esperados em cada caso (as mensagens do checkVersion de antes da
  // separação em checkPricingModel, pela mesma ordem), com o passo que cada um
  // fecha e o passo onde se corrige. Mudar uma mensagem ou um passo parte isto.
  const cases: [string, ModelCheckInput, [message: string, gate: number, fix: number][]][] = [
    ["completo", product(), []],
    [
      "sem opções",
      product({ options: [] }),
      [
        ["O produto precisa de pelo menos uma medida ou uma escolha", 5, 4],
        ['Linha "Fabrico": "L" não existe neste produto', 3, 3],
        ['Linha "Fabrico": "H" não existe neste produto', 3, 3],
        ['Linha "Quadro": "L" não existe neste produto', 2, 2],
        ['Linha "Quadro": "H" não existe neste produto', 2, 2],
      ],
    ],
    ["sem linhas", product({ lines: [] }), [["A fórmula não tem linhas de custo", 3, 2]]],
    [
      "sem nada",
      product({ options: [], lines: [] }),
      [
        ["O produto precisa de pelo menos uma medida ou uma escolha", 5, 4],
        ["A fórmula não tem linhas de custo", 3, 2],
      ],
    ],
    [
      "largura e altura sem limites",
      product({ options: [newWidth, newHeight, colour] }),
      [
        ["A largura não tem mínimo e máximo: escreva os limites que o cliente pode pedir", 5, 5],
        ["A altura não tem mínimo e máximo: escreva os limites que o cliente pode pedir", 5, 5],
      ],
    ],
    [
      // Outra medida sem limites é só aviso; e sem medidas, L/H não existem.
      "outra medida sem limites",
      product({
        options: [width, height, { ...newWidth, key: "profundidade", var: "P" }, colour],
      }),
      [],
    ],
    [
      "máximo fora do passo",
      product({ options: [width, { ...height, max: 2505 }, colour] }),
      [
        [
          "A medida altura: com mínimo 1000 e passo 10, o máximo 2505 nunca é aceite (o último valor aceite é 2500). Mude o máximo para 2500, ou o mínimo ou o passo.",
          5,
          5,
        ],
      ],
    ],
    [
      "escolha vazia",
      product({ options: [width, height, { ...colour, values: [] }] }),
      [["A opção cor não tem valores permitidos", 4, 4]],
    ],
    [
      "linha com variável em falta",
      product({ lines: [{ ...tubeLine, quantityExpr: "Z" }] }),
      [['Linha "Quadro": "Z" não existe neste produto', 2, 2]],
    ],
    [
      "margem por decidir num componente",
      product({
        valueComponents: { cor: { preto: { ...tube, name: "Motor", margin: null } } },
      }),
      [["Margem por decidir em: Motor", 6, 6]],
    ],
    [
      "margem por decidir numa linha de mão de obra",
      product({ lines: [{ ...labourLine, item: { ...sector, margin: null } }, tubeLine] }),
      [["Margem por decidir em: Serralharia", 6, 3]],
    ],
    [
      "regra que fala de uma opção que não existe",
      product({ productRules: [{ conditions: [], effect: { type: "hide", option: "motor" } }] }),
      [["Regra 1 do produto: Usa opções que o produto não tem: motor", 6, 6]],
    ],
    [
      "conta auxiliar inválida",
      product({ variables: [{ name: "n", expr: "L +" }] }),
      [["Variável n: Expressão incompleta", 6, 6]],
    ],
    ["sem imagem", product({ imageUrl: null }), []],
    [
      "duas opções com a mesma chave",
      product({ options: [width, height, colour, colour] }),
      [["Há duas opções com a chave «cor»: retire uma delas (a loja confundia-as)", 4, 4]],
    ],
    ["sem nome", product({ name: "  " }), [["O produto não tem nome", 1, 1]]],
    [
      "linha sem artigo",
      product({ lines: [{ ...tubeLine, item: undefined }, labourLine] }),
      [['Linha "Quadro": o artigo ou o sector já não existe', 2, 2]],
    ],
  ];

  it.each(cases)("%s", (_name, input, expected) => {
    const issues = checkPricingModel(input);
    const blocking = issues.filter((issue) => issue.blocking);
    expect(
      blocking.map((issue) => [issue.message, gateStep(issue.where), problemStep(issue.where)]),
    ).toEqual(expected);
    const progress = wizardProgress({ issues, editable: true });
    // O passo mais à frente que abre é o primeiro que algum bloqueio fecha.
    const firstGate = Math.min(6, ...expected.map(([, gate]) => gate));
    expect(progress.reachable).toBe(firstGate);
    // Cada passo fecha exatamente com os bloqueios que lhe cabem.
    for (const step of progress.steps) {
      expect(step.blocking.map((issue) => issue.message)).toEqual(
        expected.filter(([, gate]) => gate === step.n).map(([message]) => message),
      );
    }
  });

  it("cada bloqueio fecha um passo igual ou posterior ao passo onde se corrige", () => {
    for (const [, input] of cases) {
      for (const issue of checkPricingModel(input).filter((entry) => entry.blocking)) {
        expect(gateStep(issue.where)).toBeGreaterThanOrEqual(problemStep(issue.where));
      }
    }
  });

  it("a versão em falta fecha logo o passo 1, sem texto de «Falta»", () => {
    const progress = wizardProgress({
      issues: [{ blocking: true, message: "Versão não encontrada", where: { kind: "version" } }],
      editable: true,
    });
    expect(progress.reachable).toBe(1);
    expect(progress.steps[0]!.missing).toEqual([]);
  });
});

describe("leva largura e altura", () => {
  it("sem L e H só pesa no passo 6 e corrige-se no passo 1 (repor)", () => {
    const input = product({ options: [width, colour], lines: [fixedTube, fixedLabour] });
    input.model.hasMeasures = true;
    const progress = progressOf(input);
    expect(progress.reachable).toBe(6);
    expect(progress.steps[5]!.missing).toEqual(["a largura e a altura"]);
    expect(problemStep(progress.steps[5]!.blocking[0]!.where)).toBe(1);
  });
});

describe("opções com preço próprio", () => {
  it("margem da opção e valor sem medidas em falta só pesam no passo 6", () => {
    const input = product({ options: [colour], lines: [fixedTube, fixedLabour] });
    input.model.optionCosts = [
      {
        key: "cor",
        name: "Cor",
        margin: null,
        values: [
          {
            key: "preto",
            label: "Preto",
            cost: { bands: [{ upTo: "15", cost: "80" }], above: "120", flat: null },
          },
        ],
      },
    ];
    const progress = progressOf(input);
    expect(progress.reachable).toBe(6);
    expect(progress.steps[5]!.missing).toEqual(["a margem de Cor", "o valor sem medidas em Cor"]);
    expect(problemStep(progress.steps[5]!.blocking[0]!.where)).toBe(4);
  });
});
