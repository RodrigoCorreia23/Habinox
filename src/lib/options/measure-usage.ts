/**
 * O que usa a largura e a altura do sistema num produto: linhas de custo (do
 * assistente ou do Avançado), contas e regras. Serve para recusar «não leva
 * largura e altura» enquanto houver alguma coisa que conte com elas (o preço
 * mudaria ou a fórmula partia sem ninguém dar por isso). Puro.
 */
import { parseExpression, variablesOf } from "@/lib/pricing/expression";
import { ruleOptionKeys } from "./rule-keys";
import type { Condition, Rule } from "./schema";

export interface MeasureUsageInput {
  /** Nomes por que a fórmula conhece as medidas: as letras (L, H) e as chaves (largura…). */
  names: readonly string[];
  lines: readonly { label: string; quantityExpr: string; conditions: readonly Condition[] }[];
  variables: readonly { name: string; expr: string }[];
  /** Regras desta versão, pela ordem (as da biblioteca não tocam nas medidas do produto). */
  rules: readonly Rule[];
}

/** Variáveis de uma expressão; se não se ler, procura as palavras soltas. */
function usesAny(expr: string, names: ReadonlySet<string>): boolean {
  try {
    return [...variablesOf(parseExpression(expr))].some((name) => names.has(name));
  } catch {
    return (expr.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? []).some((word) => names.has(word));
  }
}

function conditionKeys(condition: Condition): string[] {
  const keys = [condition.option];
  if ("value" in condition && typeof condition.value === "object" && condition.value)
    keys.push(condition.value.option);
  return keys;
}

/** Descrições curtas («a linha «Chapa»», «a conta AREA», «a regra 2») do que as usa. */
export function measureUsage(input: MeasureUsageInput): string[] {
  const names = new Set(input.names);
  const found: string[] = [];
  for (const line of input.lines) {
    if (
      usesAny(line.quantityExpr, names) ||
      line.conditions.some((condition) => conditionKeys(condition).some((key) => names.has(key)))
    )
      found.push(`a linha «${line.label}»`);
  }
  for (const variable of input.variables) {
    if (usesAny(variable.expr, names)) found.push(`a conta ${variable.name}`);
  }
  input.rules.forEach((rule, index) => {
    if (ruleOptionKeys(rule).some((key) => names.has(key))) found.push(`a regra ${index + 1}`);
  });
  return found;
}
