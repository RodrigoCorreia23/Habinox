/**
 * Preço próprio de um valor de opção (ex.: a cor RAL 9016 do portão), escrito
 * uma vez na biblioteca e usado por todos os produtos que oferecem esse valor.
 *
 * Os números são € de CUSTO; a margem da opção vai por cima, como em qualquer
 * outro custo. Com medidas, o custo sai dos escalões de m² (largura × altura do
 * produto, as variáveis L e H do sistema); sem medidas, do valor fixo.
 *
 * Puro: daqui sai a expressão que o motor avalia (como quantidade de um item a
 * 1 €) e a frase que o Bruno lê.
 */
import { z } from "zod";
import { parseDecimal, ZERO } from "@/lib/money";
import type { ProductOptionDef } from "@/lib/options";
import { calculatePrice, type FormulaLine, type PricedItem } from "./calculate";
import {
  ALL_TIERS_ZERO,
  builderExpression,
  MAX_TIERS,
  parseBuilderNumber,
  tierSpecSchema,
  type TierSpec,
} from "./builder";

export interface OptionCostBand {
  /** «Até» inclusivo, em m², decimal com ponto. */
  upTo: string;
  /** € de custo nesse escalão, decimal com ponto. */
  cost: string;
}

export interface OptionCost {
  /**
   * 0..20 escalões de m², com os «até» a subir. Vazio = o valor não tem preço
   * por m² (só serve produtos sem medidas, com o valor fixo).
   */
  bands: OptionCostBand[];
  /** € de custo acima do último escalão; null quando não há escalões. */
  above: string | null;
  /** € de custo em produtos sem medidas; null = este valor não serve produtos sem medidas. */
  flat: string | null;
}

const NUMBER_IN_COST = "Escreva um valor em € em cada escalão (ex.: 80 ou 12,50)";
const NUMBER_IN_UP_TO = "Escreva até quantos m² vai cada escalão (ex.: 10 ou 12,5)";
export const THOUSANDS_SEPARATOR = "Escreva sem separador de milhares (ex.: 1500 ou 1500,50)";
export const ALL_COSTS_ZERO =
  "O custo não pode ser zero em todos os escalões: escolha «Sem custo extra»";
export const NO_COST =
  "Escreva os escalões de m² ou o valor para produtos sem medidas (ou escolha «Sem custo extra»)";
const FLAT_ZERO =
  "O valor para produtos sem medidas é o único custo e não pode ser zero: escolha «Sem custo extra»";

/**
 * «1.500» escrito à portuguesa (mil e quinhentos) seria lido como 1,5: um ponto
 * seguido de exatamente três algarismos, sem zero à esquerda, é recusado em vez
 * de adivinhar. «0.125», «1.5» e «1,500» continuam a ser decimais.
 */
const THOUSANDS = /^[1-9]\d{0,2}(\.\d{3})+$/;
const looksLikeThousands = (value: unknown) =>
  typeof value === "string" && THOUSANDS.test(value.trim());

/** "12,5" / "12.5" / "" → "12.5" / null; inválido → mensagem. */
const flatSchema = z
  .union([z.string(), z.null()], { error: "Escreva o valor para produtos sem medidas em €" })
  .optional()
  .transform((value, ctx) => {
    if (value == null) return null;
    if (looksLikeThousands(value)) {
      ctx.addIssue({ code: "custom", message: THOUSANDS_SEPARATOR });
      return z.NEVER;
    }
    const parsed = parseBuilderNumber(value, "");
    if (parsed === null) {
      ctx.addIssue({
        code: "custom",
        message: "Escreva o valor para produtos sem medidas em € (ex.: 50 ou 12,50) ou deixe vazio",
      });
      return z.NEVER;
    }
    return parsed === "" ? null : parsed;
  });

const isZero = (value: string) => parseBuilderNumber(value, "0") === "0";

/** Os escalões de um custo no formato do construtor (a «quantidade» é o custo em €). */
export function optionCostTierSpec(cost: {
  bands: readonly OptionCostBand[];
  above: string | null;
}): TierSpec {
  return {
    mode: "tiers",
    basis: "area",
    bands: cost.bands.map((band) => ({ upTo: band.upTo, quantity: band.cost })),
    above: cost.above ?? "",
  };
}

/**
 * Custo escrito pelo Bruno (vírgula ou ponto, até 4 casas) → OptionCost com
 * decimais de ponto. As regras dos escalões são as do construtor (`tierSpecSchema`):
 * «até» maior que zero e a subir, no máximo 20, e a fórmula tem de caber no motor.
 * Os escalões podem ficar vazios quando há valor para produtos sem medidas (ex.:
 * uma cor que só serve chaminés e caixas de correio).
 *
 * Zeros: uma regra só. Um zero é válido quando há custo noutro sítio (escalões a
 * zero = grátis com medidas; «Produto sem medidas» 0 = grátis sem medidas); tudo
 * a zero é recusado, porque isso é «Sem custo extra». Números com separador de
 * milhares («1.500») são recusados (ver `THOUSANDS`).
 */
export const optionCostSchema = z
  .object(
    {
      bands: z
        .array(
          z.object(
            {
              upTo: z.string({ error: "Escreva o «até» de cada escalão em m²" }),
              cost: z.string({ error: NUMBER_IN_COST }),
            },
            { error: "Escalão inválido" },
          ),
          { error: "Escreva os escalões" },
        )
        .max(MAX_TIERS, `No máximo ${MAX_TIERS} escalões`)
        .optional(),
      above: z
        .union([z.string(), z.null()], { error: "Escreva o custo acima do último escalão" })
        .optional(),
      flat: flatSchema,
    },
    { error: "Preço da opção inválido" },
  )
  .transform((input, ctx): OptionCost => {
    const bands = input.bands ?? [];
    const above = input.above?.trim() ?? "";
    const flat = input.flat;
    const flatPositive = flat !== null && !isZero(flat);

    // «1.500» seria lido como 1,5: recusa antes de qualquer outra regra.
    let thousands = false;
    bands.forEach((band, index) => {
      for (const field of ["upTo", "cost"] as const) {
        if (looksLikeThousands(band[field])) {
          ctx.addIssue({
            code: "custom",
            path: ["bands", index, field],
            message: THOUSANDS_SEPARATOR,
          });
          thousands = true;
        }
      }
    });
    if (looksLikeThousands(above)) {
      ctx.addIssue({ code: "custom", path: ["above"], message: THOUSANDS_SEPARATOR });
      thousands = true;
    }
    if (thousands) return z.NEVER;

    // Sem escalões: só o valor para produtos sem medidas.
    if (bands.length === 0 && above === "") {
      if (flat === null) {
        ctx.addIssue({ code: "custom", path: ["bands"], message: NO_COST });
        return z.NEVER;
      }
      if (!flatPositive) {
        ctx.addIssue({ code: "custom", path: ["flat"], message: FLAT_ZERO });
        return z.NEVER;
      }
      return { bands: [], above: null, flat };
    }
    if (bands.length === 0) {
      ctx.addIssue({ code: "custom", path: ["bands"], message: "Escreva pelo menos um escalão" });
      return z.NEVER;
    }

    // Escalões todos a zero com valor sem medidas: grátis com medidas, válido.
    // O `tierSpecSchema` recusa-o, por isso valida-se com um «acima» provisório.
    const allZero = [...bands.map((band) => band.cost), above].every(
      (value) => value.trim() !== "" && parseBuilderNumber(value, "") === "0",
    );
    const zeroAllowed = allZero && flatPositive;
    const parsed = tierSpecSchema.safeParse({
      ...optionCostTierSpec({ bands, above: zeroAllowed ? "1" : above }),
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        // Os escalões do construtor falam de «quantidade»; aqui são € de custo.
        const path = issue.path.map((part) => (part === "quantity" ? "cost" : part));
        // O «até» são m², o custo são €: a mensagem segue o campo.
        const message =
          issue.message === ALL_TIERS_ZERO
            ? ALL_COSTS_ZERO
            : issue.message.startsWith("Escreva um número em cada escalão")
              ? issue.path[2] === "upTo"
                ? NUMBER_IN_UP_TO
                : NUMBER_IN_COST
              : issue.message === "Escreva a quantidade acima do último escalão"
                ? "Escreva o custo acima do último escalão"
                : issue.message;
        ctx.addIssue({ code: "custom", path, message });
      }
      return z.NEVER;
    }
    return {
      bands: parsed.data.bands.map((band) => ({ upTo: band.upTo, cost: band.quantity })),
      above: zeroAllowed ? "0" : parsed.data.above,
      flat,
    };
  });

/**
 * O jsonb `option_values.cost` lido da BD. Passa pelas mesmas regras da escrita;
 * null = em falta ou estragado (gravado fora da action, por um script…). Quem lê
 * trata o null como «preço inválido» em vez de rebentar.
 */
export function readOptionCost(json: unknown): OptionCost | null {
  const parsed = optionCostSchema.safeParse(json);
  return parsed.success ? parsed.data : null;
}

/**
 * Expressão do custo (em €) para o motor de preços. Com medidas: escalões de
 * L × H; sem medidas: o valor fixo. null = o valor não tem preço para este
 * tipo de produto (sem escalões, ou sem medidas e sem valor fixo): o
 * `checkPricingModel` bloqueia.
 */
export function optionCostExpression(cost: OptionCost, hasMeasures: boolean): string | null {
  if (hasMeasures) {
    if (cost.bands.length === 0 || cost.above === null) return null;
    return builderExpression(optionCostTierSpec(cost));
  }
  if (cost.flat === null) return null;
  return builderExpression({ basis: "one", factor: "0", fixed: cost.flat });
}

const euros = (value: string) => `${value.replace(".", ",")} €`;

/** «até 10 m² 80 €; até 20 m² 140 €; acima 200 €; sem medidas 50 €». */
export function describeOptionCost(cost: OptionCost): string {
  const parts = cost.bands.map(
    (band) => `até ${band.upTo.replace(".", ",")} m² ${euros(band.cost)}`,
  );
  if (cost.above !== null && cost.bands.length > 0) parts.push(`acima ${euros(cost.above)}`);
  if (cost.flat !== null) parts.push(`sem medidas ${euros(cost.flat)}`);
  return parts.join("; ");
}

/** Uma opção de escolha com valores de preço próprio, tal como uma versão de produto a oferece. */
export interface OptionCostInfo {
  key: string;
  name: string;
  /** Margem da opção (fração, texto decimal); null = por decidir. */
  margin: string | null;
  /** Só os valores oferecidos na versão que têm custo (null = custo gravado estragado). */
  values: { key: string; label: string; cost: OptionCost | null }[];
}

/** A expressão do custo de um valor; null se não houver valor aplicável ou se estiver estragado. */
export function safeOptionCostExpression(
  cost: OptionCost | null,
  hasMeasures: boolean,
): string | null {
  if (cost === null) return null;
  try {
    return optionCostExpression(cost, hasMeasures);
  } catch {
    // Custo estragado (ExpressionError ou forma inesperada): sem preço, nunca rebentar a loja.
    return null;
  }
}

/**
 * Linhas geradas (não gravadas) para os valores com preço próprio: uma por valor,
 * que só conta quando esse valor está escolhido. A quantidade é o custo em € e o
 * item vale 1 €, por isso o snapshot guarda o custo e a margem como em qualquer
 * linha. Sem valor aplicável (sem medidas e sem valor fixo) a linha fica sem
 * item: o motor recusa o preço em vez de o dar sem a cor.
 */
export function optionCostLines(
  costs: readonly OptionCostInfo[],
  hasMeasures: boolean,
): FormulaLine[] {
  return costs.flatMap((option) => {
    const item: PricedItem = {
      code: "",
      name: option.name,
      unitCost: parseDecimal("1"),
      margin: option.margin === null ? null : parseDecimal(option.margin),
    };
    return option.values.map((value): FormulaLine => {
      const expression = safeOptionCostExpression(value.cost, hasMeasures);
      return {
        label: `${option.name}: ${value.label}`,
        kind: "option",
        quantityExpr: expression ?? "0",
        unit: "€",
        conditions: [{ option: option.key, op: "in", values: [value.key] }],
        ...(expression !== null && { item }),
      };
    });
  });
}

// ── Backoffice: o bloco «Preço» de um valor e a pré-visualização ────────────

/** As três escolhas do bloco «Preço» de um valor de opção. */
export const VALUE_PRICE_MODES = ["none", "area", "erp"] as const;
export type ValuePriceMode = (typeof VALUE_PRICE_MODES)[number];

/**
 * O bloco «Preço» de um valor, como chega do formulário: sem custo extra, preço
 * próprio (escalões de m² e valor sem medidas) ou um artigo do ERP. As três são
 * exclusivas: o resultado tem sempre um dos dois a null.
 */
export const valuePriceSchema = z
  .discriminatedUnion(
    "mode",
    [
      z.object({ mode: z.literal("none") }),
      z.object({ mode: z.literal("area"), cost: optionCostSchema }),
      z.object({
        mode: z.literal("erp"),
        materialId: z.uuid({ error: "Escolha o artigo do ERP" }),
      }),
    ],
    { error: "Escolha como se calcula o preço deste valor" },
  )
  .transform((input): { cost: OptionCost | null; materialId: string | null } => {
    switch (input.mode) {
      case "none":
        return { cost: null, materialId: null };
      case "area":
        return { cost: input.cost, materialId: null };
      case "erp":
        return { cost: null, materialId: input.materialId };
    }
  });

/** Tamanho de exemplo da pré-visualização, em mm (4 × 2,55 m = 10,2 m²). */
export const PREVIEW_SIZE = { widthMm: 4000, heightMm: 2550 } as const;

export type OptionCostPreview =
  | {
      ok: true;
      /** Custo em cêntimos (o que o Bruno escreveu para esse tamanho). */
      costCents: number;
      /** Preço sem IVA em cêntimos; null = a opção ainda não tem margem. */
      priceCents: number | null;
    }
  /** Este valor não tem preço para esse tipo de produto (ex.: sem medidas e sem valor fixo). */
  | { ok: false };

/**
 * O que o motor de preços cobra por este valor num produto de exemplo: com
 * medidas (largura × altura em mm) ou sem medidas (`size` null). Passa pelo
 * próprio `calculatePrice`, com as mesmas linhas da loja, por isso a
 * pré-visualização do backoffice nunca diz um número diferente do da loja.
 */
export function previewOptionCost(
  cost: OptionCost,
  margin: string | null,
  size: { widthMm: number; heightMm: number } | null,
): OptionCostPreview {
  const option: OptionCostInfo = {
    key: "opcao",
    name: "Opção",
    // Sem margem, calcula-se só o custo (margem 0) e o preço fica null.
    margin: margin ?? "0",
    values: [{ key: "valor", label: "Valor", cost }],
  };
  const choice: ProductOptionDef = {
    key: "opcao",
    type: "choice",
    required: true,
    values: [{ key: "valor" }],
  };
  const dimension = (key: string, variable: string): ProductOptionDef => ({
    key,
    type: "dimension",
    var: variable,
    required: true,
  });
  const result = calculatePrice({
    options: size ? [dimension("largura", "L"), dimension("altura", "H"), choice] : [choice],
    values: size
      ? { largura: size.widthMm, altura: size.heightMm, opcao: "valor" }
      : { opcao: "valor" },
    lines: optionCostLines([option], size !== null),
    consumablesRate: ZERO,
  });
  if (!result.ok) return { ok: false };
  const line = result.lines[0];
  if (!line) return { ok: false };
  return {
    ok: true,
    costCents: line.costCents,
    priceCents: margin === null ? null : line.priceCents,
  };
}
