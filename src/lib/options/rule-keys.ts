/** As opções de que uma regra fala (ex.: para saber se uma medida está em uso). Puro. */
import type { Rule } from "./schema";

/** Todas as opções que uma regra lê ou afeta. */
export function ruleOptionKeys(rule: Rule): string[] {
  const keys = new Set<string>();
  for (const condition of rule.conditions) {
    keys.add(condition.option);
    if ("value" in condition && typeof condition.value === "object" && condition.value) {
      keys.add(condition.value.option);
    }
  }
  if ("option" in rule.effect) keys.add(rule.effect.option);
  return [...keys];
}
