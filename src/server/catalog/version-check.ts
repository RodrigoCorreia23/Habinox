/**
 * A parte pura da validação de uma versão de produto: recebe o modelo de preço
 * já montado e as regras, e devolve cada problema com o sítio a que diz respeito
 * (uma opção, uma linha, uma regra…). Não lê a BD.
 *
 * O `checkVersion` (rules.ts) chama esta função e junta o que só a BD sabe
 * (escalões que nunca se aplicam, artigos desaparecidos do ERP). O assistente
 * de produto usa a mesma lista para decidir que passo está por completar, por
 * isso um passo nunca bloqueia com algo que a publicação deixaria passar.
 */
import type { LineKind } from "@/lib/pricing";
import {
  blockedDefaults,
  lastReachable,
  type OptionType,
  type Rule,
  validateRules,
} from "@/lib/options";
import {
  optionCostTierSpec,
  safeOptionCostExpression,
  tierRange,
  unusedTiersWarning,
  validateFormula,
} from "@/lib/pricing";
import type { PricingModel } from "./formula";

/**
 * margin: opção sem margem; flat: sem valor para produtos sem medidas; area: sem
 * preço por m² (só valor fixo) num produto com medidas; invalid: custo estragado;
 * double: o valor tem outro preço (componente do ERP ou linha própria);
 * unused-tier: escalão que nunca se aplica (aviso).
 */
export type OptionCostProblem = "margin" | "flat" | "area" | "invalid" | "double" | "unused-tier";

/** Um artigo ou sector sem margem e a linha onde aparece (null = componente de uma escolha). */
export interface MissingMargin {
  name: string;
  lineIndex: number | null;
  lineKind: LineKind | null;
}

export type IssueWhere =
  | { kind: "product"; field: "name" | "category" | "image" }
  | { kind: "no-options" }
  /**
   * Preço próprio dos valores de uma opção (escrito na opção da biblioteca):
   * margem em falta, sem valor para produtos sem medidas, escalões inválidos ou
   * que nunca se aplicam.
   */
  | { kind: "option-cost"; key: string; name: string; problem: OptionCostProblem }
  /**
   * O produto leva largura e altura, mas faltam as medidas L e H (`missing`), ou
   * existem e não são obrigatórias ou uma regra pode escondê-las (`optional`).
   */
  | { kind: "measures"; missing: ("L" | "H")[]; optional?: ("L" | "H")[] }
  | { kind: "option"; key: string; name: string; type: OptionType }
  /** A largura ou a altura do sistema ainda sem mínimo e máximo (por fazer, não um erro). */
  | { kind: "limits"; key: string; name: string }
  | { kind: "no-lines" }
  | { kind: "line"; index: number; label: string; lineKind: LineKind }
  | { kind: "variable"; index: number; name: string }
  | { kind: "rule"; index: number; library: boolean }
  | { kind: "margin"; items: MissingMargin[] }
  | { kind: "defaults" }
  /** Artigos que desapareceram do ERP (só o checkVersion sabe, lê a BD). */
  | { kind: "erp" }
  /** A versão não existe (já não há nada a corrigir no produto). */
  | { kind: "version" };

export interface VersionIssue {
  /** true = impede validar/publicar; false = aviso. */
  blocking: boolean;
  message: string;
  where: IssueWhere;
}

export interface ModelCheckInput {
  model: PricingModel;
  product: { name: string; categoryId: string | null; imageUrl: string | null };
  /** Regras desta versão (product_version_id = versão), pela ordem. */
  productRules: Rule[];
  /** Regras da biblioteca (sem versão), pela ordem. */
  libraryRules: Rule[];
}

const n = (value: number) => new Intl.NumberFormat("pt-PT").format(value);

export function checkPricingModel(input: ModelCheckInput): VersionIssue[] {
  const { model, product } = input;
  const { options, variables = [], lines } = model.input;
  const issues: VersionIssue[] = [];
  const block = (message: string, where: IssueWhere) =>
    issues.push({ blocking: true, message, where });
  const warn = (message: string, where: IssueWhere) =>
    issues.push({ blocking: false, message, where });
  const nameOf = (key: string) => model.meta.find((meta) => meta.key === key)?.name ?? key;

  // O nome e a categoria são obrigatórios na BD; ficam aqui para a validação ser completa.
  if (product.name.trim() === "")
    block("O produto não tem nome", { kind: "product", field: "name" });
  if (!product.categoryId)
    block("O produto não tem categoria", { kind: "product", field: "category" });
  if (options.length === 0)
    block("O produto precisa de pelo menos uma medida ou uma escolha", { kind: "no-options" });
  // Duas opções com a mesma chave colidem: a configuração e o preço leem values[chave].
  const seenKeys = new Set<string>();
  for (const option of options) {
    if (seenKeys.has(option.key)) {
      block(`Há duas opções com a chave «${option.key}»: retire uma delas (a loja confundia-as)`, {
        kind: "option",
        key: option.key,
        name: nameOf(option.key),
        type: option.type,
      });
    }
    seenKeys.add(option.key);
  }
  if (!product.imageUrl) {
    warn("O produto não tem imagem: na loja aparece um cartão vazio", {
      kind: "product",
      field: "image",
    });
  }
  // As linhas `option` são geradas pelos valores com preço próprio: não contam como linhas de custo.
  const isOptionLine = (index: number) => lines[index]?.kind === "option";
  if (lines.every((line) => line.kind === "option"))
    block("A fórmula não tem linhas de custo", { kind: "no-lines" });

  // Com medidas, L e H são do sistema: o m² das opções com preço é sempre L × H.
  const dimension = (v: "L" | "H") =>
    options.find((option) => option.type === "dimension" && option.var === v);
  if (model.hasMeasures) {
    const missingSides = (["L", "H"] as const).filter((v) => !dimension(v));
    if (missingSides.length > 0) {
      const names = missingSides.map((v) => (v === "L" ? "a largura (L)" : "a altura (H)"));
      block(`O produto leva largura e altura, mas falta ${names.join(" e ")}`, {
        kind: "measures",
        missing: [...missingSides],
      });
    }
    // O m² precisa sempre das duas: uma medida opcional deixa a cor sem preço na loja.
    const sideName = (v: "L" | "H") => (v === "L" ? "A largura (L)" : "A altura (H)");
    for (const v of ["L", "H"] as const) {
      const option = dimension(v);
      if (!option) continue;
      if (!option.required) {
        block(`${sideName(v)} tem de ser obrigatória: o preço por m² precisa dela`, {
          kind: "measures",
          missing: [],
          optional: [v],
        });
      }
      if (
        model.rules.some((rule) => rule.effect.type === "hide" && rule.effect.option === option.key)
      ) {
        warn(
          `${sideName(v)} pode ser escondida por uma regra: sem ela o preço por m² não se calcula`,
          { kind: "measures", missing: [], optional: [v] },
        );
      }
    }
  }

  for (const option of options) {
    const where: IssueWhere = {
      kind: "option",
      key: option.key,
      name: nameOf(option.key),
      type: option.type,
    };
    if (option.type === "choice" && (option.values?.length ?? 0) === 0) {
      block(`A opção ${option.key} não tem valores permitidos`, where);
    }
    const system = model.hasMeasures && (option.var === "L" || option.var === "H");
    if (option.type === "dimension" && system && (option.min == null || option.max == null)) {
      // Sem limites na largura e na altura, o cliente pediria qualquer tamanho e os
      // escalões de m² não se conseguem conferir.
      block(
        `${option.var === "L" ? "A largura" : "A altura"} não tem mínimo e máximo: escreva os limites que o cliente pode pedir`,
        { kind: "limits", key: option.key, name: nameOf(option.key) },
      );
    } else if (option.type === "dimension" && (option.min == null || option.max == null)) {
      warn(
        `A medida ${option.key} não tem mínimo e máximo: o cliente pode pedir qualquer tamanho`,
        where,
      );
    }
    if (option.type === "dimension" || option.type === "number") {
      // O passo conta a partir do mínimo: com mínimo 5 e passo 10, o máximo 1000 nunca é aceite.
      const bounds = {
        min: option.min ?? null,
        max: option.max ?? null,
        step: option.step ?? null,
      };
      const last = lastReachable(bounds);
      if (last !== null && bounds.max !== null && bounds.step !== null) {
        const what = option.type === "dimension" ? "A medida" : "O número";
        block(
          `${what} ${option.key}: com mínimo ${n(bounds.min ?? 0)} e passo ${n(bounds.step)}, o máximo ${n(bounds.max)} nunca é aceite (o último valor aceite é ${n(last)}). Mude o máximo para ${n(last)}, ou o mínimo ou o passo.`,
          where,
        );
      }
    }
  }

  for (const issue of validateFormula({ options, variables, lines })) {
    // Linhas geradas: a expressão é do sistema; o que falhar (L/H em falta) já tem bloqueio próprio.
    if (issue.where.kind === "line" && isOptionLine(issue.where.index)) continue;
    if (issue.where.kind === "variable") {
      const name = variables[issue.where.index]?.name ?? "";
      block(`Variável ${name}: ${issue.message}`, {
        kind: "variable",
        index: issue.where.index,
        name,
      });
    } else {
      const line = lines[issue.where.index];
      block(`Linha "${line?.label}": ${issue.message}`, {
        kind: "line",
        index: issue.where.index,
        label: line?.label ?? "",
        lineKind: line?.kind ?? "material",
      });
    }
  }

  for (const issue of validateRules(options, input.productRules)) {
    block(`Regra ${issue.index + 1} do produto: ${issue.message}`, {
      kind: "rule",
      index: issue.index,
      library: false,
    });
  }
  for (const issue of validateRules(options, input.libraryRules, { library: true })) {
    block(`Regra ${issue.index + 1} da biblioteca: ${issue.message}`, {
      kind: "rule",
      index: issue.index,
      library: true,
    });
  }

  // Margens por decidir: o preço não se calcula sem elas. No construtor a margem
  // é de cada linha, por isso o mesmo artigo em duas linhas conta duas vezes; a
  // mensagem junta só os nomes, sem repetidos.
  const missing: MissingMargin[] = [];
  const seen = new Set<string>();
  const note = (name: string, lineIndex: number | null, lineKind: LineKind | null) => {
    const key = `${lineIndex ?? "componente"}:${name}`;
    if (seen.has(key)) return;
    seen.add(key);
    missing.push({ name, lineIndex, lineKind });
  };
  lines.forEach((line, index) => {
    if (line.kind === "option") return; // margem da opção: ver abaixo
    for (const item of [
      ...(line.item ? [line.item] : []),
      ...Object.values(line.itemByOption?.items ?? {}),
    ]) {
      if (item.margin === null) note(item.name, index, line.kind);
    }
  });
  for (const byValue of Object.values(model.input.valueComponents ?? {})) {
    for (const item of Object.values(byValue))
      if (item.margin === null) note(item.name, null, null);
  }
  if (missing.length > 0) {
    const names = [...new Set(missing.map((item) => item.name))];
    block(`Margem por decidir em: ${names.join(", ")}`, {
      kind: "margin",
      items: missing,
    });
  }

  checkOptionCosts(model, block, warn);

  lines.forEach((line, index) => {
    if (line.kind === "option") return;
    const where: IssueWhere = { kind: "line", index, label: line.label, lineKind: line.kind };
    if (line.itemByOption && Object.keys(line.itemByOption.items).length === 0) {
      block(`Linha "${line.label}": nenhum valor da opção tem artigo`, where);
    } else if (!line.item && !line.itemByOption) {
      block(`Linha "${line.label}": o artigo ou o sector já não existe`, where);
    }
  });

  // O que vem escolhido não pode cair numa regra que bloqueia (a loja abriria com «não é possível»).
  const defaults: Record<string, string | boolean> = {};
  for (const option of model.meta) {
    const chosen = option.values.find((value) => value.isDefault) ?? option.values[0];
    if (option.type === "choice" && chosen) defaults[option.key] = chosen.key;
  }
  for (const message of blockedDefaults(options, model.rules, defaults)) {
    const names = model.meta
      .filter((option) => option.type === "choice" && defaults[option.key])
      .map((option) => {
        const value = option.values.find((v) => v.key === defaults[option.key]);
        return `${option.name}: ${value?.label ?? defaults[option.key]}`;
      })
      .join(", ");
    warn(
      `Os valores que vêm escolhidos (${names}) caem numa regra que bloqueia («${message}»): a loja abriria com esse aviso. Escolha outro valor por omissão.`,
      { kind: "defaults" },
    );
  }

  return issues;
}

/**
 * Valores com preço próprio (cores…): margem da opção, valor para produtos sem
 * medidas e escalões que nunca se aplicam com os limites de L e H.
 */
function checkOptionCosts(
  model: PricingModel,
  block: (message: string, where: IssueWhere) => void,
  warn: (message: string, where: IssueWhere) => void,
) {
  const { options } = model.input;
  const side = (v: "L" | "H") => {
    const option = options.find((o) => o.type === "dimension" && o.var === v);
    return option ? { min: option.min ?? null, max: option.max ?? null } : null;
  };
  const range = model.hasMeasures ? tierRange("area", { L: side("L"), H: side("H") }) : null;

  for (const option of model.optionCosts) {
    const where = (problem: OptionCostProblem): IssueWhere => ({
      kind: "option-cost",
      key: option.key,
      name: option.name,
      problem,
    });
    if (option.margin === null) {
      block(
        `A opção ${option.name} tem valores com preço, mas não tem margem: escreva-a na opção`,
        where("margin"),
      );
    }
    for (const value of option.values) {
      const name = `«${option.name}: ${value.label}»`;
      // Dois preços para o mesmo valor somar-se-iam sem ninguém dar por isso.
      const component = model.input.valueComponents?.[option.key]?.[value.key];
      const ownLine = model.input.lines.find(
        (line) =>
          line.kind !== "option" &&
          (line.conditions ?? []).some(
            (condition) =>
              condition.option === option.key &&
              ((condition.op === "in" &&
                condition.values.length === 1 &&
                condition.values[0] === value.key) ||
                (condition.op === "eq" && condition.value === value.key)),
          ),
      );
      if (component || ownLine) {
        const other = component
          ? `o artigo ${component.name}`
          : `a linha de custo «${ownLine!.label}»`;
        block(`${name} tem dois preços (o da opção e ${other}): escolha só um`, where("double"));
      }
      if (value.cost === null) {
        block(`${name} tem um preço inválido: corrija-o na opção`, where("invalid"));
        continue;
      }
      if (safeOptionCostExpression(value.cost, model.hasMeasures) === null) {
        const problem: OptionCostProblem = !model.hasMeasures
          ? "flat"
          : value.cost.bands.length === 0
            ? "area"
            : "invalid";
        block(
          problem === "flat"
            ? `${name} não tem valor para produtos sem medidas: escreva-o na opção`
            : problem === "area"
              ? `${name} só tem valor para produtos sem medidas: escreva os escalões de m² na opção`
              : `${name} tem um preço por m² inválido: corrija os escalões na opção`,
          where(problem),
        );
        continue;
      }
      if (!model.hasMeasures) continue;
      const warning = unusedTiersWarning(optionCostTierSpec(value.cost), range);
      if (warning) warn(`${name}: ${warning}`, where("unused-tier"));
    }
  }
}

/** Os itens do modelo (artigos, sectores, componentes), para procurar os desaparecidos do ERP. */
export function modelItemCodes(model: PricingModel): string[] {
  const codes = [
    ...model.input.lines.flatMap((line) => [
      ...(line.item ? [line.item.code] : []),
      ...Object.values(line.itemByOption?.items ?? {}).map((item) => item.code),
    ]),
    ...Object.values(model.input.valueComponents ?? {}).flatMap((byValue) =>
      Object.values(byValue).map((item) => item.code),
    ),
  ];
  // As linhas das opções com preço próprio não têm código (não vêm do ERP).
  return [...new Set(codes)].filter(Boolean);
}
