/**
 * Histórico de custos de um artigo do ERP, para mostrar no backoffice: cada custo
 * observado com a variação em relação ao anterior. Só apresentação (a variação em
 * float chega para 1 casa decimal); os preços usam sempre o custo em Decimal. Puro.
 */
export interface CostObservation {
  cost: string;
  observedAt: Date;
}

export interface CostHistoryEntry extends CostObservation {
  /** Variação em % face ao custo anterior; null no primeiro ou se o anterior era 0. */
  changePercent: number | null;
}

/** Do mais recente para o mais antigo, com a variação de cada um. */
export function costHistory(observations: readonly CostObservation[]): CostHistoryEntry[] {
  const sorted = [...observations].sort((a, b) => a.observedAt.getTime() - b.observedAt.getTime());
  return sorted
    .map((entry, index) => {
      const previous = index > 0 ? Number(sorted[index - 1]!.cost) : null;
      const changePercent =
        previous === null || previous === 0 ? null : (Number(entry.cost) / previous - 1) * 100;
      return { ...entry, changePercent };
    })
    .reverse();
}

/** «+4,0 %» / «−2,5 %»; null quando não há variação a mostrar (< 0,05 %). */
export function formatChange(percent: number | null): string | null {
  if (percent === null || Math.abs(percent) < 0.05) return null;
  const text = Math.abs(percent).toLocaleString("pt-PT", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return `${percent > 0 ? "+" : "−"}${text} %`;
}

/** Variação entre o primeiro e o último custo do período (null com menos de dois). */
export function overallChange(observations: readonly CostObservation[]): number | null {
  if (observations.length < 2) return null;
  const sorted = [...observations].sort((a, b) => a.observedAt.getTime() - b.observedAt.getTime());
  const first = Number(sorted[0]!.cost);
  return first === 0 ? null : (Number(sorted.at(-1)!.cost) / first - 1) * 100;
}

/**
 * Junta o custo em vigor do artigo quando o histórico não o tem (artigos criados
 * antes de haver histórico): o mais recente do histórico tem de ser o custo atual.
 */
export function withCurrentCost(
  observations: readonly CostObservation[],
  current: CostObservation,
): CostObservation[] {
  const latest = observations.reduce<CostObservation | null>(
    (best, entry) => (!best || entry.observedAt > best.observedAt ? entry : best),
    null,
  );
  if (latest && Number(latest.cost) === Number(current.cost)) return [...observations];
  return [...observations, current];
}
