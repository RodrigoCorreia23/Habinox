/**
 * «Preço desde» de um produto: o preço da configuração mais pequena que o cliente
 * consegue pedir, com as medidas no mínimo e as escolhas que vêm escolhidas (as
 * mesmas com que o configurador abre). É sempre um preço que existe. Puro.
 */
import { resolveConfig } from "../options/resolve";
import type { ProductOptionDef, Rule } from "../options/schema";

export interface StartingMeta {
  key: string;
  values: readonly { key: string; isDefault: boolean }[];
  defaultValue: number | string | boolean | null;
}

/**
 * Configuração de partida do «desde». Null se uma medida obrigatória não tiver
 * mínimo (o produto ainda não podia estar publicado assim).
 */
export function startingInput(
  options: readonly ProductOptionDef[],
  meta: readonly StartingMeta[],
  rules: readonly Rule[],
): Record<string, unknown> | null {
  const input: Record<string, unknown> = {};
  for (const option of options) {
    const preset = meta.find((entry) => entry.key === option.key);
    const fallback = preset?.defaultValue ?? null;
    if (option.type === "boolean") {
      input[option.key] = fallback === true;
    } else if (option.type === "choice") {
      const chosen =
        preset?.values.find((value) => value.isDefault)?.key ??
        (typeof fallback === "string" ? fallback : option.values?.[0]?.key);
      if (chosen !== undefined) input[option.key] = chosen;
    } else if (option.type === "dimension") {
      const value = option.min ?? (typeof fallback === "number" ? fallback : null);
      if (value === null) {
        if (option.required) return null;
        continue;
      }
      input[option.key] = value;
    } else {
      const value = typeof fallback === "number" ? fallback : (option.min ?? null);
      if (value !== null) input[option.key] = value;
      else if (option.required) return null;
    }
  }
  // Uma regra pode deixar de fora o que vem escolhido (ex.: inox só escovado): o
  // configurador troca para o primeiro permitido, e o «desde» faz o mesmo.
  for (let round = 0; round < 3; round++) {
    const { state } = resolveConfig(options, rules, input);
    let changed = false;
    for (const option of options) {
      const allowed = state[option.key]?.allowed;
      const chosen = input[option.key];
      if (allowed && typeof chosen === "string" && !allowed.includes(chosen) && allowed[0]) {
        input[option.key] = allowed[0];
        changed = true;
      }
    }
    if (!changed) break;
  }
  return input;
}
