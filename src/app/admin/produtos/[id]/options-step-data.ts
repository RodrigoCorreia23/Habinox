/**
 * Dados do passo «Cores e opções»: as opções da biblioteca que a versão usa,
 * com os valores oferecidos e o preço de cada valor no tamanho de exemplo
 * (calculado pelo mesmo motor da loja), e as que ainda se podem juntar. Puro:
 * recebe as linhas já lidas da BD.
 */
import type { LocalizedText } from "@/lib/localized";
import { formatEuros } from "@/lib/money";
import { fractionToPercent } from "@/lib/percent";
import { describeOptionCost, previewOptionCost, readOptionCost } from "@/lib/pricing/option-cost";
import type { OptionsStepOption } from "./wizard-steps";

export interface VersionOptionRow {
  productOption: { id: string };
  option: {
    id: string;
    name: LocalizedText;
    type: string;
    margin: string | null;
    productId: string | null;
  };
  allowed: { optionValueId: string; isDefault: boolean; position: number }[];
  libraryValues: {
    id: string;
    label: LocalizedText;
    position: number;
    cost: unknown;
    materialId: string | null;
    archivedAt: Date | null;
  }[];
}

export interface LibraryOptionRow {
  id: string;
  name: LocalizedText;
  type: string;
  values: number;
}

/** Tamanho de exemplo em mm; null = o produto não leva medidas. */
export type SampleSize = { widthMm: number; heightMm: number } | null;

const metres = (mm: number) =>
  new Intl.NumberFormat("pt-PT", { maximumFractionDigits: 3 }).format(mm / 1000);

/** «tamanho de exemplo, 4 × 2,5 m (10 m²)» / «produto sem medidas». */
export function sampleLabel(size: SampleSize): string {
  if (!size) return "produto sem medidas";
  const area = (size.widthMm * size.heightMm) / 1_000_000;
  return `tamanho de exemplo, ${metres(size.widthMm)} × ${metres(size.heightMm)} m (${new Intl.NumberFormat("pt-PT", { maximumFractionDigits: 4 }).format(area)} m²)`;
}

export function optionsStepData(input: {
  rows: VersionOptionRow[];
  library: LibraryOptionRow[];
  articles: { id: string; name: string }[];
  size: SampleSize;
}): {
  attached: OptionsStepOption[];
  available: { id: string; label: string; hint: string }[];
} {
  const choices = input.rows.filter(
    (row) => row.option.type === "choice" || row.option.type === "boolean",
  );
  const attached = choices.map((row): OptionsStepOption => {
    const margin = row.option.margin === null ? null : fractionToPercent(row.option.margin);
    const offeredIds = new Set(row.allowed.map((entry) => entry.optionValueId));
    const values = row.libraryValues.map((value) => {
      const offered = offeredIds.has(value.id);
      const cost = readOptionCost(value.cost);
      const costInvalid = value.cost !== null && value.cost !== undefined && cost === null;
      // Divisão antiga do produto: o custo, se houver, está numa linha do Avançado.
      let price =
        row.option.productId !== null ? "custo nas linhas do Avançado" : "sem custo extra";
      let sample: string | null = null;
      let sampleProblem = false;
      if (cost) {
        price = describeOptionCost(cost);
        const result = previewOptionCost(cost, row.option.margin, input.size);
        if (!result.ok) {
          sample = input.size
            ? "sem preço por m²: escreva os escalões na opção"
            : "sem valor para produtos sem medidas: escreva-o na opção";
          sampleProblem = true;
        } else {
          sample =
            result.priceCents === null
              ? `custo ${formatEuros(result.costCents)} · falta a margem`
              : `custo ${formatEuros(result.costCents)} → preço ${formatEuros(result.priceCents)}`;
        }
      } else if (costInvalid) {
        price = "preço inválido";
        sample = "corrija o preço na opção";
        sampleProblem = true;
      } else if (value.materialId) {
        const article = input.articles.find((entry) => entry.id === value.materialId);
        price = `artigo do ERP: ${article?.name ?? "desaparecido"}`;
      }
      return {
        id: value.id,
        label: value.label.pt,
        offered,
        isDefault: row.allowed.some((entry) => entry.optionValueId === value.id && entry.isDefault),
        archived: value.archivedAt !== null,
        price,
        sample,
        sampleProblem: offered && sampleProblem,
      };
    });
    return {
      productOptionId: row.productOption.id,
      optionId: row.option.id,
      name: row.option.name.pt,
      type: row.option.type as "choice" | "boolean",
      margin,
      own: row.option.productId !== null,
      priced: row.libraryValues.some(
        (value) => offeredIds.has(value.id) && value.cost !== null && value.cost !== undefined,
      ),
      values,
    };
  });
  const used = new Set(input.rows.map((row) => row.option.id));
  const available = input.library
    .filter(
      (option) => (option.type === "choice" || option.type === "boolean") && !used.has(option.id),
    )
    .map((option) => ({
      id: option.id,
      label: option.name.pt,
      hint:
        option.type === "boolean"
          ? "Sim/não · sem preço"
          : `Escolha · ${option.values} ${option.values === 1 ? "valor" : "valores"}`,
    }));
  return { attached, available };
}
