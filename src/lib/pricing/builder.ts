/**
 * Construtor de produto: cada linha de custo diz «como conta» sem fórmula à
 * vista — quantidade = fixo + fator × base, ou por escalões da base («até 15 m²
 * → 2 h; até 30 m² → 5 h; acima → 8 h»), com a base a sair das medidas
 * (largura L e altura H, em metros na fórmula). Puro e testado: daqui sai a
 * expressão que o motor de preços avalia e a frase que o Bruno lê.
 */
import { z } from "zod";
import { ExpressionError, FLOAT_TOLERANCE, parseExpression } from "./expression";

export const BASES = ["one", "area", "width", "height", "perimeter"] as const;
export type Basis = (typeof BASES)[number];

/** Linear: fixo + fator × base. As linhas antigas não têm `mode`. */
export interface LinearSpec {
  mode?: undefined;
  basis: Basis;
  /** Texto decimal com ponto ("2", "0.5"). */
  factor: string;
  /** Texto decimal com ponto; "0" = sem parte fixa. */
  fixed: string;
}

export const TIER_BASES = ["area", "width", "height", "perimeter"] as const;
export type TierBasis = (typeof TIER_BASES)[number];
export const MAX_TIERS = 20;

export interface TierBand {
  /** «Até» inclusivo, na unidade da base (m² ou m), decimal com ponto. */
  upTo: string;
  /** Quantidade da linha nesse escalão (h, m, un.…), decimal com ponto. */
  quantity: string;
}

/** Por escalões: o primeiro «até» que serve dá a quantidade; acima do último, `above`. */
export interface TierSpec {
  mode: "tiers";
  basis: TierBasis;
  /** 1..20, com os «até» a subir. */
  bands: TierBand[];
  above: string;
}

export type BuilderSpec = LinearSpec | TierSpec;

/** Expressão de cada base; as letras L e H são as medidas marcadas como largura e altura. */
export const BASIS_EXPR: Record<Basis, string> = {
  one: "1",
  area: "L * H",
  width: "L",
  height: "H",
  perimeter: "2 * (L + H)",
};

/** Que medidas cada base precisa no produto. */
export const BASIS_NEEDS: Record<Basis, ("L" | "H")[]> = {
  one: [],
  area: ["L", "H"],
  width: ["L"],
  height: ["H"],
  perimeter: ["L", "H"],
};

/** Nome curto de cada base para o Bruno (a unidade da linha é dele). */
export const BASIS_LABEL: Record<Basis, string> = {
  one: "uma vez",
  area: "por m²",
  width: "por metro de largura",
  height: "por metro de altura",
  perimeter: "por metro de perímetro",
};

const DECIMAL = /^\d{1,6}(\.\d{1,4})?$/;

/** "2,5" / "2.5" / " 2 " → "2.5"; vazio → fallback; inválido → null. */
export function parseBuilderNumber(input: string, fallback: string): string | null {
  const text = input.trim().replace(",", ".");
  if (text === "") return fallback;
  if (!DECIMAL.test(text)) return null;
  return String(Number(text));
}

const pt = (value: string) => value.replace(".", ",");

/** Quantidade do motor: "1 + 2 * (L * H)". Sempre parseável pelo analisador de expressões. */
export function builderExpression(spec: BuilderSpec): string {
  if (spec.mode === "tiers") {
    const args = [
      BASIS_EXPR[spec.basis],
      ...spec.bands.flatMap((band) => [pt(band.upTo), pt(band.quantity)]),
      pt(spec.above),
    ];
    const expression = `escaloes(${args.join("; ")})`;
    parseExpression(expression);
    return expression;
  }
  const fixed = Number(spec.fixed);
  const factor = Number(spec.factor);
  const base = BASIS_EXPR[spec.basis];
  let variable = "";
  if (factor !== 0) {
    if (spec.basis === "one") variable = pt(spec.factor);
    else variable = factor === 1 ? `(${base})` : `${pt(spec.factor)} * (${base})`;
  }
  const expression =
    fixed !== 0 && variable ? `${pt(spec.fixed)} + ${variable}` : variable || pt(spec.fixed);
  parseExpression(expression); // garante que o motor a aceita
  return expression;
}

/** Unidade da base dos escalões, como o Bruno a lê: «15 m²», «4 m de largura». */
export const TIER_UNIT: Record<TierBasis, string> = {
  area: "m²",
  width: "m de largura",
  height: "m de altura",
  perimeter: "m de perímetro",
};

/** Nome da base no seletor «por escalões de …». */
export const TIER_LABEL: Record<TierBasis, string> = {
  area: "m²",
  width: "largura",
  height: "altura",
  perimeter: "perímetro",
};

/** Frase para o Bruno: «2 × m²», «1 h + 2 h × m²», «2 h até 15 m²; 5 h até 30 m²; 8 h acima». */
export function describeQuantity(spec: BuilderSpec, unit: string): string {
  const u = unit ? ` ${unit}` : "";
  if (spec.mode === "tiers") {
    const bands = spec.bands.map(
      (band) => `${pt(band.quantity)}${u} até ${pt(band.upTo)} ${TIER_UNIT[spec.basis]}`,
    );
    return [...bands, `${pt(spec.above)}${u} acima`].join("; ");
  }
  const fixed = Number(spec.fixed);
  const factor = Number(spec.factor);
  const per: Record<Basis, string> = {
    one: "",
    area: "por m²",
    width: "por metro de largura",
    height: "por metro de altura",
    perimeter: "por metro de perímetro",
  };
  const variable =
    factor === 0
      ? ""
      : spec.basis === "one"
        ? `${pt(spec.factor)}${u}`
        : `${pt(spec.factor)}${u} ${per[spec.basis]}`;
  if (fixed !== 0 && variable) return `${pt(spec.fixed)}${u} + ${variable}`;
  if (variable) return variable;
  return `${pt(spec.fixed)}${u}`;
}

// ── Escalões: validação e alcance ──────────────────────────────────────────

/** Número bem escrito mas fora do DECIMAL (mais de 6 algarismos ou de 4 casas). */
const LOOKS_NUMERIC = /^\d+([.,]\d+)?$/;
const NUMBER_TOO_LONG =
  "Número demasiado comprido: até 6 algarismos antes da vírgula e 4 casas decimais (ex.: 2 ou 0,5)";

const tierNumber = (message: string) =>
  z.string({ error: message }).transform((value, ctx) => {
    const parsed = parseBuilderNumber(value, "");
    if (parsed === null || parsed === "") {
      const tooLong = parsed === null && LOOKS_NUMERIC.test(value.trim());
      ctx.addIssue({ code: "custom", message: tooLong ? NUMBER_TOO_LONG : message });
      return z.NEVER;
    }
    return parsed;
  });

const NUMBER_IN_TIER = "Escreva um número em cada escalão (ex.: 2 ou 0,5)";
export const ALL_TIERS_ZERO = "A quantidade não pode ser zero em todos os escalões";
export const TIERS_TOO_LONG =
  "Escalões a mais ou números demasiado compridos para uma fórmula: junte escalões ou use menos casas decimais";

/**
 * Escalões escritos pelo Bruno (vírgula ou ponto, até 4 casas) → TierSpec com
 * decimais de ponto. Recusa «até» a zero, repetidos ou a descer, quantidade 0
 * em todos os escalões (como o linear recusa quantidade zero) e escalões que não
 * cabem numa fórmula do motor (mais de 500 caracteres).
 */
export const tierSpecSchema = z
  .object({
    mode: z.literal("tiers"),
    basis: z.enum(TIER_BASES, {
      error: "Escolha a base dos escalões: m², largura, altura ou perímetro",
    }),
    bands: z
      .array(z.object({ upTo: tierNumber(NUMBER_IN_TIER), quantity: tierNumber(NUMBER_IN_TIER) }), {
        error: "Escreva os escalões",
      })
      .min(1, "Escreva pelo menos um escalão")
      .max(MAX_TIERS, `No máximo ${MAX_TIERS} escalões`),
    above: tierNumber("Escreva a quantidade acima do último escalão"),
  })
  .superRefine((spec, ctx) => {
    const unit = TIER_UNIT[spec.basis];
    let previous: number | null = null;
    let failed = false;
    spec.bands.forEach((band, index) => {
      const upTo = Number(band.upTo);
      if (upTo <= 0) {
        ctx.addIssue({
          code: "custom",
          path: ["bands", index, "upTo"],
          message: "O «até» de cada escalão tem de ser maior que zero",
        });
      } else if (previous !== null && upTo === previous) {
        ctx.addIssue({
          code: "custom",
          path: ["bands", index, "upTo"],
          message: `Os escalões têm de subir: ${pt(band.upTo)} ${unit} aparece duas vezes`,
        });
      } else if (previous !== null && upTo < previous) {
        ctx.addIssue({
          code: "custom",
          path: ["bands", index, "upTo"],
          message: `Os escalões têm de subir: ${pt(band.upTo)} ${unit} aparece depois de ${pt(String(previous))} ${unit}`,
        });
      }
      if (upTo <= 0 || (previous !== null && upTo <= previous)) failed = true;
      previous = previous === null ? upTo : Math.max(previous, upTo);
    });
    // Zero num escalão é válido (ex.: «até 1 m² → 0 h»); em todos, a linha nunca conta.
    if ([...spec.bands.map((band) => band.quantity), spec.above].every((q) => Number(q) === 0)) {
      ctx.addIssue({ code: "custom", path: ["above"], message: ALL_TIERS_ZERO });
      failed = true;
    }
    // Só com tudo o resto certo: a expressão gerada tem de caber no analisador.
    if (!failed) {
      try {
        builderExpression(spec);
      } catch (error) {
        if (!(error instanceof ExpressionError)) throw error;
        ctx.addIssue({ code: "custom", path: ["bands"], message: TIERS_TOO_LONG });
      }
    }
  });

/** Mín./máx. das medidas marcadas como largura (L) e altura (H), em mm. */
export interface MeasureBounds {
  L: { min: number | null; max: number | null } | null;
  H: { min: number | null; max: number | null } | null;
}

/**
 * Intervalo possível da base dos escalões (m² ou m) com as medidas permitidas.
 * null = não se sabe (falta a medida ou o mínimo/máximo).
 */
export function tierRange(
  basis: TierBasis,
  bounds: MeasureBounds,
): { min: number; max: number } | null {
  const side = (v: "L" | "H") => {
    const b = bounds[v];
    if (!b || b.min == null || b.max == null) return null;
    return { min: b.min / 1000, max: b.max / 1000 };
  };
  const needs = BASIS_NEEDS[basis].map(side);
  if (needs.some((s) => s === null)) return null;
  const [a, b] = needs as { min: number; max: number }[];
  switch (basis) {
    case "area":
      return { min: a!.min * b!.min, max: a!.max * b!.max };
    case "perimeter":
      return { min: 2 * (a!.min + b!.min), max: 2 * (a!.max + b!.max) };
    case "width":
    case "height":
      return a!;
  }
}

const TIER_NOUN: Record<TierBasis, string> = {
  area: "a área",
  width: "a largura",
  height: "a altura",
  perimeter: "o perímetro",
};

// A mesma tolerância do motor (tierQuantity): o aviso tem de bater com o escalão aplicado.
const show = (value: number) => pt(String(Math.round(value * 10_000) / 10_000));

/**
 * Aviso (não bloqueia) quando algum escalão nunca se aplica com as medidas
 * permitidas. null = todos podem aplicar-se, ou não se sabe o intervalo.
 */
export function unusedTiersWarning(
  spec: TierSpec,
  range: { min: number; max: number } | null,
): string | null {
  if (!range) return null;
  const unit = spec.basis === "area" ? "m²" : "m";
  const unused: string[] = [];
  let lower = -Infinity;
  for (const band of spec.bands) {
    const upTo = Number(band.upTo);
    // O escalão serve para x em ]lower; upTo]; aplica-se se o intervalo o tocar.
    const applies = range.min <= upTo + FLOAT_TOLERANCE && range.max > lower + FLOAT_TOLERANCE;
    if (!applies) unused.push(`«até ${pt(band.upTo)} ${unit}»`);
    lower = Math.max(lower, upTo);
  }
  if (range.max <= lower + FLOAT_TOLERANCE) unused.push(`«acima de ${show(lower)} ${unit}»`);
  if (unused.length === 0) return null;
  const which =
    unused.length === 1
      ? `o escalão ${unused[0]} nunca se aplica`
      : `os escalões ${unused.slice(0, -1).join(", ")} e ${unused.at(-1)} nunca se aplicam`;
  return `Com as medidas permitidas ${TIER_NOUN[spec.basis]} vai de ${show(range.min)} a ${show(range.max)} ${unit}: ${which}`;
}

/**
 * Ao passar uma linha linear a escalões: a quantidade que a linha dá hoje com as
 * medidas mínimas (o primeiro escalão é o das peças pequenas). Sem mínimos
 * conhecidos, a parte fixa ou, sem ela, o fator. Decimal com ponto, até 4 casas.
 */
export function linearStartQuantity(spec: LinearSpec, bounds: MeasureBounds): string {
  const fixed = Number(spec.fixed);
  const factor = Number(spec.factor);
  const base = spec.basis === "one" ? 1 : (tierRange(spec.basis, bounds)?.min ?? null);
  const value = base === null ? (fixed !== 0 ? fixed : factor) : fixed + factor * base;
  return String(Math.round(value * 10_000) / 10_000);
}
