/**
 * Assistente de produto: os 6 passos pela ordem de trabalho (Produto →
 * Materiais → Mão de obra → Cores e opções → Medidas → Rever e publicar), que
 * passo está completo e até onde se pode ir. Puro: recebe os problemas já calculados por `checkPricingModel`
 * (os mesmos do `checkVersion`) e não lê a BD. O progresso não se guarda:
 * recalcula-se em cada pedido.
 *
 * Invariante (testada): um passo só fica por completar com problemas que o
 * `checkVersion` também bloqueia. Se a publicação deixa passar, o assistente
 * também deixa.
 */
import { z } from "zod";
import type { StepStatus } from "@/components/admin/step-list";
import type { IssueWhere, VersionIssue } from "@/server/catalog/version-check";

export const WIZARD_STEPS = [
  { n: 1, id: "produto", title: "Produto" },
  { n: 2, id: "materiais", title: "Materiais" },
  { n: 3, id: "mao-de-obra", title: "Mão de obra" },
  { n: 4, id: "opcoes", title: "Cores e opções" },
  { n: 5, id: "medidas", title: "Medidas" },
  { n: 6, id: "rever", title: "Rever e publicar" },
] as const;

export type StepNumber = (typeof WIZARD_STEPS)[number]["n"];
export const LAST_STEP: StepNumber = 6;

/** `?passo=` da URL: 1 a 6; qualquer outra coisa conta como 1. */
export const stepParam = z.coerce.number().int().min(1).max(6).catch(1);

export function parseStep(value: unknown): StepNumber {
  return stepParam.parse(Array.isArray(value) ? value[0] : value) as StepNumber;
}

export function stepTitle(n: StepNumber): string {
  return WIZARD_STEPS[n - 1]!.title;
}

/** Passo onde se corrige o problema (para «Corrigir → passo N»). */
export function problemStep(where: IssueWhere): StepNumber {
  switch (where.kind) {
    case "product":
    case "version":
    // L e H são do sistema: criam-se (ou repõem-se) no passo 1, «Leva largura e altura?».
    case "measures":
      return 1;
    case "no-lines":
      return 2;
    case "line":
      return where.lineKind === "labour" ? 3 : 2;
    case "margin": {
      // Corrige-se na linha onde o artigo aparece; um componente de uma opção, no 6.
      const first = where.items.find((item) => item.lineKind !== null);
      if (!first) return 6;
      return first.lineKind === "labour" ? 3 : 2;
    }
    // Sem medidas, o produto precisa de pelo menos uma opção (passo 4).
    case "no-options":
    case "defaults":
    // Corrige-se na opção da biblioteca; no produto, é no passo das opções que se vê.
    case "option-cost":
      return 4;
    case "option":
      return where.type === "dimension" || where.type === "number" ? 5 : 4;
    case "limits":
      return 5;
    case "variable":
    case "rule":
    case "erp":
      return 6;
  }
}

/**
 * Passo que o problema impede de dar por completo. As margens por decidir, as
 * regras e as contas do Avançado só pesam no passo 6: o Bruno pode avançar e
 * decidir no fim. «Sem linhas de custo» fecha o passo 3 (pelo menos uma linha
 * entre os passos 2 e 3, antes das opções); os limites da largura e da altura
 * fecham o passo 5 (o 6 só abre com eles), tal como um produto sem medidas e
 * sem nenhuma opção.
 */
export function gateStep(where: IssueWhere): StepNumber {
  switch (where.kind) {
    case "no-lines":
      return 3;
    // Sem largura e altura, basta uma escolha (passo 4) ou uma medida extra (passo
    // 5): fecha o 5, para a medida se poder acrescentar antes de rever.
    case "no-options":
      return 5;
    case "margin":
    case "variable":
    case "rule":
    case "erp":
    case "defaults":
    // L e H em falta (só pelo Avançado): o passo 1 repõe-nas; pesa ao publicar.
    case "measures":
    // Como as margens: o Bruno pode avançar e decidir o preço da opção no fim.
    case "option-cost":
      return 6;
    default:
      return problemStep(where);
  }
}

/** Texto curto para «Falta: …» no rodapé. */
export function missingText(where: IssueWhere): string {
  switch (where.kind) {
    case "product":
      return where.field === "name" ? "o nome" : where.field === "category" ? "a categoria" : "";
    case "no-options":
      return "uma opção (passo 4) ou uma medida: o produto não leva largura e altura";
    case "measures":
      return where.optional?.length ? "a largura e a altura obrigatórias" : "a largura e a altura";
    case "option-cost":
      return where.problem === "margin"
        ? `a margem de ${where.name}`
        : where.problem === "flat"
          ? `o valor sem medidas em ${where.name}`
          : where.problem === "area"
            ? `o preço por m² em ${where.name}`
            : `corrigir o preço de ${where.name}`;
    case "option":
      return where.type === "choice" ? `valores em ${where.name}` : `corrigir ${where.name}`;
    case "limits":
      return `os limites de ${where.name}`;
    case "no-lines":
      return "uma linha de custo (material ou mão de obra)";
    case "line":
      return `corrigir ${where.label}`;
    case "margin":
      return where.items.length === 1
        ? `a margem de ${where.items[0]!.name}`
        : `${where.items.length} margens`;
    case "variable":
      return `corrigir a conta ${where.name}`;
    case "rule":
      return where.library
        ? "corrigir uma regra da biblioteca"
        : `corrigir a regra ${where.index + 1}`;
    case "defaults":
      return "outro valor por omissão";
    case "erp":
    case "version":
      return "";
  }
}

/**
 * O que já se fez em cada passo (2 = há linhas de material, 3 = há linhas de mão
 * de obra, 4 = há opções, 5 = a largura e a altura têm limites, ou o produto não
 * leva medidas). Um passo vazio pode estar «completo» (nada o impede), mas não
 * está «feito»: não se marca com ✓ nem se salta ao retomar.
 */
export type StepContent = Partial<Record<StepNumber, boolean>>;

export interface WizardStepState {
  n: StepNumber;
  id: (typeof WIZARD_STEPS)[number]["id"];
  title: string;
  complete: boolean;
  /** O passo tem conteúdo (o 1 tem sempre: nome e categoria). */
  filled: boolean;
  /** Para lá do primeiro passo por completar: não se abre. */
  locked: boolean;
  /** Problemas que impedem dar este passo por completo. */
  blocking: VersionIssue[];
  /** «Falta: …», sem repetidos. */
  missing: string[];
}

export interface WizardProgress {
  steps: WizardStepState[];
  /** O passo mais à frente que se pode abrir (o primeiro por completar, ou 6). */
  reachable: StepNumber;
}

export function wizardProgress(input: {
  issues: readonly VersionIssue[];
  /** false = produto publicado sem rascunho: tudo à vista, só de leitura. */
  editable: boolean;
  /** Sem isto, todos os passos contam como tendo conteúdo. */
  content?: StepContent;
}): WizardProgress {
  const blocking = input.editable ? input.issues.filter((issue) => issue.blocking) : [];
  const steps = WIZARD_STEPS.map((step) => {
    const mine = blocking.filter((issue) => gateStep(issue.where) === step.n);
    return {
      n: step.n,
      id: step.id,
      title: step.title,
      complete: mine.length === 0,
      filled: step.n === 1 || step.n === LAST_STEP || (input.content?.[step.n] ?? true),
      locked: false,
      blocking: mine,
      missing: [...new Set(mine.map((issue) => missingText(issue.where)).filter(Boolean))],
    };
  });
  const firstIncomplete = steps.find((step) => !step.complete);
  const reachable = firstIncomplete?.n ?? LAST_STEP;
  for (const step of steps) step.locked = step.n > reachable;
  return { steps, reachable };
}

/**
 * Sem `?passo=`: retoma onde o Bruno ficou, o passo a seguir ao último com
 * conteúdo, sem passar do primeiro por completar. Um passo vazio antes de um
 * com conteúdo foi deixado vazio de propósito (ex.: um produto sem mão de obra
 * ou sem opções) e não se volta a abrir; um passo vazio depois de tudo o que se fez é
 * o próximo a fazer, mesmo estando «completo».
 */
export function resumeStep(progress: WizardProgress): StepNumber {
  const lastFilled = progress.steps.reduce(
    (last, step) => (step.n < LAST_STEP && step.filled ? step.n : last),
    1,
  );
  return Math.min(progress.reachable, lastFilled + 1) as StepNumber;
}

/** Problemas que o Bruno tem de corrigir (e não só «ainda falta fazer»). */
const REAL_PROBLEMS: ReadonlySet<IssueWhere["kind"]> = new Set([
  "option",
  "line",
  "variable",
  "rule",
  "product",
  "version",
]);

/**
 * Estado do passo na barra: ✓ só com conteúdo e sem nada a impedir; um passo
 * vazio fica «por fazer»; o 6 só fica feito ao publicar.
 */
export function stepStatus(step: WizardStepState, editable: boolean): StepStatus {
  if (!editable) return "done";
  if (step.locked) return "todo";
  if (!step.complete) {
    return step.blocking.some((issue) => REAL_PROBLEMS.has(issue.where.kind))
      ? "problem"
      : "current";
  }
  if (step.n === LAST_STEP) return "current";
  return step.filled ? "done" : "todo";
}

/** O passo a mostrar e, se o pedido ia mais à frente do que se pode, o aviso. */
export function resolveStep(
  requested: StepNumber,
  progress: WizardProgress,
): { step: StepNumber; blockedFrom: StepNumber | null } {
  if (requested <= progress.reachable) return { step: requested, blockedFrom: null };
  return { step: progress.reachable, blockedFrom: requested };
}

/** «Para chegar a Cores e opções, complete primeiro: Mão de obra». */
export function blockedMessage(target: StepNumber, progress: WizardProgress): string {
  const pending = progress.steps
    .filter((step) => step.n < target && !step.complete)
    .map((step) => step.title);
  return `Para chegar a ${stepTitle(target)}, complete primeiro: ${pending.join(", ")}`;
}
