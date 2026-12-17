/**
 * Assistente de produto: o editor em 6 passos, pela ordem em que o Bruno
 * trabalha (Produto → Materiais → Mão de obra → Cores e opções → Medidas →
 * Rever e publicar), um passo por página (`?passo=N`). Só se avança com o passo completo; voltar atrás é livre. Pedir
 * um passo à frente do possível volta ao primeiro por completar, com aviso.
 *
 * As regras de preço vivem em cada custo (material, mão de obra, valor da
 * opção), nunca nas medidas: a largura e a altura são do sistema desde o passo
 * 1 e o passo 5 só escreve os limites. Reutiliza as linhas de custo
 * (builder.tsx), as opções da biblioteca (wizard-steps.tsx), as regras e o
 * diálogo de publicar (rules-section.tsx). Quem decide se um passo está completo é o
 * wizard.ts, a partir dos mesmos problemas do `checkVersion`.
 */
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ArrowRight, ArrowUpRight, ImageOff } from "lucide-react";
import { ProductPhotosField } from "@/components/admin/product-photos-field";
import { listProductPhotos } from "@/server/catalog/product-photos";
import { ModelField } from "@/components/admin/model-field";
import { Notice } from "@/components/admin/notice";
import { PageBody } from "@/components/admin/page-body";
import { PageHeader } from "@/components/admin/page-header";
import { Panel, Section } from "@/components/admin/section";
import { StatusBadge, VersionStatusBadge } from "@/components/admin/status-badge";
import type { VersionStatus } from "@/components/admin/status";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format-date";
import { objectPosition } from "@/lib/images";
import type { Rule } from "@/lib/options";
import { requireAdmin } from "@/server/auth/session";
import { getBuilderData, listBuilderSources } from "@/server/catalog/builder";
import { listLines, loadPricingModel } from "@/server/catalog/formula";
import { productModelInfo } from "@/server/catalog/models";
import { listOptions } from "@/server/catalog/options";
import { getProduct, listLeafCategories, listVersionOptions } from "@/server/catalog/products";
import { checkVersionIssues, listRules } from "@/server/catalog/rules";
import type { IssueWhere, VersionIssue } from "@/server/catalog/version-check";
import { getVatRate } from "@/server/settings";
import { createDraftAction } from "../actions";
import { ArchiveProductButton, RestoreProductButton } from "../archive-zone";
import { ProductForm } from "../forms";
import type { OptionInfo } from "../formula-forms";
import { computePreview, sampleInput } from "../preview";
import { CostsStep, MeasuresStep } from "./builder";
import {
  ruleIssuesAt,
  sampleDescription,
  stampOf,
  versionDifferences,
  withOptionNames,
} from "./editor-data";
import { InlineEditGroup } from "./inline-edit-row";
import { optionsStepData, sampleLabel, type SampleSize } from "./options-step-data";
import { PublishDialog, RulesSection } from "./rules-section";
import { SamplePrice } from "./sample-price";
import { SectionNav } from "./section-nav";
import { HasMeasuresControl, OptionsStep } from "./wizard-steps";
import {
  blockedMessage,
  LAST_STEP,
  parseStep,
  problemStep,
  resolveStep,
  resumeStep,
  type StepContent,
  type StepNumber,
  stepStatus,
  stepTitle,
  wizardProgress,
} from "./wizard";

/** O que o Bruno faz em cada passo (por baixo do título). */
const STEP_INTRO: Record<StepNumber, string> = {
  1: "Nome, categoria, descrição e imagem (mudam logo na loja) e se o produto leva largura e altura.",
  2: "Os artigos do Odoo que o produto leva sempre. Em cada um, quanto leva (uma vez, por m², pela largura, pela altura ou pelo perímetro; linear ou por escalões) e a margem.",
  3: "As horas de oficina que o produto leva sempre, por secção. Em cada uma, quantas horas (linear ou por escalões de tamanho) e a margem.",
  4: "As cores e outras escolhas, da biblioteca de opções, já com o preço de cada valor. Escolha que valores o produto oferece e qual vem escolhido.",
  5: "Só os limites: o mínimo, o máximo e de quanto em quanto o cliente pode escrever a largura e a altura, em mm.",
  6: "Margens por decidir, problemas, o preço de exemplo e «Ver como o cliente». Quando estiver tudo certo, publique.",
};

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export async function WizardView({
  productId,
  query,
}: {
  productId: string;
  query: Record<string, string | string[] | undefined>;
}) {
  await requireAdmin("/admin/produtos");
  const data = await getProduct(productId);
  if (!data) notFound();
  const { product, working, published } = data;
  const shown = working ?? published;
  if (!shown) notFound();
  const editable = working !== null;
  const base = `/admin/produtos/${product.id}`;
  const hrefOf = (n: StepNumber, hash = "") => `${base}?passo=${n}${hash}`;

  const [
    categories,
    issues,
    model,
    builderData,
    builderSources,
    vatRate,
    rules,
    lines,
    publishedModel,
    versionOptions,
    library,
  ] = await Promise.all([
    listLeafCategories(),
    working ? checkVersionIssues(working.id) : Promise.resolve([] as VersionIssue[]),
    loadPricingModel(shown.id),
    getBuilderData(shown.id),
    listBuilderSources(),
    getVatRate(),
    listRules(shown.id),
    listLines(shown.id),
    working && published ? loadPricingModel(published.id) : Promise.resolve(null),
    listVersionOptions(shown.id),
    listOptions(),
  ]);

  // ── Em que passo estamos ───────────────────────────────────────────────
  const hasMeasures = shown.hasMeasures;
  const modelOptions = model?.input.options ?? [];
  const modelLines = model?.input.lines ?? [];
  const system = (v: "L" | "H") =>
    modelOptions.find((option) => option.type === "dimension" && option.var === v);
  const content: StepContent = {
    2: modelLines.some((line) => line.kind !== "labour" && line.kind !== "option"),
    3: modelLines.some((line) => line.kind === "labour"),
    4: modelOptions.some((option) => option.type === "choice" || option.type === "boolean"),
    // Sem medidas não há limites a escrever: o passo conta como feito.
    5:
      !hasMeasures ||
      (["L", "H"] as const).every((v) => system(v)?.min != null && system(v)?.max != null),
  };
  const progress = wizardProgress({ issues, editable, content });
  // Limites da largura e da altura já escritos (para confirmar antes de os perder).
  const mmText = (value: number | null | undefined) =>
    value == null ? "?" : new Intl.NumberFormat("pt-PT").format(value);
  const systemLimits =
    (["L", "H"] as const)
      .flatMap((v) => {
        const option = system(v);
        if (!option || (option.min == null && option.max == null)) return [];
        const name = v === "L" ? "largura" : "altura";
        return [`${name} ${mmText(option.min)}–${mmText(option.max)} mm`];
      })
      .join(", ") || null;
  // Sem ?passo=, retoma onde ficou (a seguir ao último passo com conteúdo).
  const requested =
    query.passo === undefined ? (editable ? resumeStep(progress) : 1) : parseStep(query.passo);
  const { step, blockedFrom } = resolveStep(requested, progress);
  if (blockedFrom !== null) redirect(`${hrefOf(step)}&bloqueado=${blockedFrom}`);
  const blockedTarget = query.bloqueado === undefined ? null : parseStep(query.bloqueado);
  const blockedNotice =
    blockedTarget !== null && blockedTarget > progress.reachable
      ? blockedMessage(blockedTarget, progress)
      : null;
  const current = progress.steps[step - 1]!;

  // ── Opções, exemplo e problemas com nomes ──────────────────────────────
  const optionInfo: OptionInfo[] = (model?.meta ?? []).map((option) => ({
    key: option.key,
    name: option.name,
    type: option.type,
    unit: option.unit,
    values: option.values,
  }));
  const named = (message: string) => withOptionNames(message, optionInfo);
  const input = model ? sampleInput(model) : {};
  // Há preço com uma opção ou com uma linha de custo (um produto sem medidas pode
  // ainda não ter opções nos passos 2 e 3 e já ter linhas «uma vez»).
  const priced = optionInfo.length > 0 || modelLines.some((line) => line.kind !== "option");
  const preview = model && priced ? computePreview(model, input, vatRate) : null;
  const before = publishedModel ? computePreview(publishedModel, input, vatRate) : null;
  const sampleText = sampleDescription(optionInfo, input);
  // Tamanho do exemplo para o preço de cada cor (o mesmo do preço de exemplo).
  const sideOf = (v: "L" | "H") => {
    const option = system(v);
    const raw = option ? input[option.key] : undefined;
    return typeof raw === "string" && raw !== "" ? Number(raw) : null;
  };
  const sampleSize: SampleSize = hasMeasures
    ? { widthMm: sideOf("L") ?? 4000, heightMm: sideOf("H") ?? 2500 }
    : null;
  const toRule = (row: (typeof rules)[number]): Rule => ({
    conditions: row.conditions,
    effect: row.effect,
  });
  const ruleScope = { productId: product.id, versionId: shown.id };
  const category = categories.find((candidate) => candidate.id === product.categoryId);
  // Arquivado: não está na loja, mesmo com versão publicada (volta com ela ao repor).
  const shopHref =
    published && category && !product.archivedAt
      ? `/pt/loja/${category.slug}/${product.slug}`
      : null;
  const lineAnchor = (index: number | null) => {
    const id = index === null ? undefined : lines[index]?.line.id;
    return id ? `#linha-${id}` : "";
  };

  /** Onde se corrige um problema: «Corrigir → passo N» (ou outra página). */
  const fixLink = (where: IssueWhere): { href: string; label: string } | null => {
    if (where.kind === "variable")
      return { href: `${base}?vista=avancado#contas`, label: "Avançado" };
    if (where.kind === "rule") {
      const rule = rules[where.index];
      return { href: hrefOf(6, rule ? `#regra-${rule.id}` : "#regras"), label: "passo 6" };
    }
    // Uma linha acrescenta-se no passo 2 ou no 3: nos dois, não há para onde mandar.
    if (where.kind === "no-lines" && (step === 2 || step === 3)) return null;
    if (where.kind === "erp") return { href: "/admin/materiais", label: "Materiais e custos" };
    if (where.kind === "version") return null;
    if (where.kind === "margin" && !where.items.some((item) => item.lineKind !== null))
      return { href: "/admin/materiais?filtro=sem-margem", label: "Materiais e custos" };
    // A margem de uma linha escrita como fórmula decide-se nessa linha, no Avançado
    // (ou, se a linha usa a margem geral do artigo, em Materiais e custos).
    if (where.kind === "margin") {
      const index = where.items.find((item) => item.lineIndex !== null)?.lineIndex ?? null;
      const row = index === null ? undefined : lines[index];
      if (row && !row.line.builder)
        return { href: `${base}?vista=avancado${lineAnchor(index)}`, label: "Avançado" };
    }
    const n = problemStep(where);
    const hash =
      where.kind === "line"
        ? lineAnchor(where.index)
        : where.kind === "margin"
          ? lineAnchor(where.items.find((item) => item.lineIndex !== null)?.lineIndex ?? null)
          : "";
    // Uma linha escrita como fórmula só se corrige no Avançado.
    if (where.kind === "line" && lines[where.index] && !lines[where.index]!.line.builder)
      return { href: `${base}?vista=avancado${hash}`, label: "Avançado" };
    return n === step && !hash ? null : { href: hrefOf(n, hash), label: `passo ${n}` };
  };

  // ── Navegação ──────────────────────────────────────────────────────────
  const navSteps = progress.steps.map((entry) => {
    const status = stepStatus(entry, editable);
    return {
      id: entry.id,
      title: entry.title,
      status,
      // A contagem só quando há algo a corrigir (não para «ainda sem linhas»).
      detail: status === "problem" && entry.n < LAST_STEP ? `${entry.blocking.length}` : undefined,
      href: hrefOf(entry.n),
      locked: entry.locked,
    };
  });

  const draftForm = (variant: "default" | "outline") =>
    published && !working ? (
      <form action={createDraftAction.bind(null, product.id, published.id)}>
        <Button type="submit" variant={variant}>
          Fazer alterações
        </Button>
      </form>
    ) : null;

  const blockingAll = issues.filter((issue) => issue.blocking);
  const warnings = issues.filter((issue) => !issue.blocking);
  const marginIssue = blockingAll.find((issue) => issue.where.kind === "margin");
  const otherBlocking = blockingAll.filter((issue) => issue.where.kind !== "margin");
  // Cada margem por decidir conta como uma coisa a resolver.
  const pendingCount =
    otherBlocking.length +
    (marginIssue?.where.kind === "margin" ? marginIssue.where.items.length : 0);
  const publishButton =
    working && blockingAll.length === 0 ? (
      <PublishDialog
        productId={product.id}
        productName={product.name.pt}
        working={working}
        published={published}
        preview={preview}
        before={before}
        differences={publishedModel && model ? versionDifferences(publishedModel, model) : []}
        sampleText={sampleText}
        variant="default"
      />
    ) : null;

  const previewHref = `/pt/pre-visualizar/${shown.id}`;

  // ── Conteúdo de cada passo ─────────────────────────────────────────────
  const builderProps = {
    productId: product.id,
    versionId: editable ? working!.id : null,
    data: builderData,
    sources: builderSources,
    hasMeasures,
  };
  const advancedNotice = builderData.advancedLines > 0 && (step === 2 || step === 3) && (
    <Notice tone="warn">
      {builderData.advancedLines === 1
        ? "Este produto tem 1 linha de custo escrita como fórmula, que o assistente não mostra."
        : `Este produto tem ${builderData.advancedLines} linhas de custo escritas como fórmula, que o assistente não mostra.`}{" "}
      Contam no preço; veja-as em{" "}
      <Link href={`${base}?vista=avancado`} className="font-medium underline underline-offset-4">
        Avançado
      </Link>
      .
    </Notice>
  );

  const issueItem = (issue: VersionIssue) => {
    const link = fixLink(issue.where);
    return (
      <li
        key={issue.message}
        className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 text-sm"
      >
        <span className="text-ink-soft">{named(issue.message)}</span>
        {link && (
          <Link href={link.href} className="link-admin shrink-0">
            Corrigir → {link.label}
          </Link>
        )}
      </li>
    );
  };

  let body: React.ReactNode;
  if (step === 1) {
    const [modelInfo, photos] = await Promise.all([
      productModelInfo(product),
      listProductPhotos(product.id),
    ]);
    body = (
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,320px)]">
        <Panel className="[&_[role=region]]:mx-0 [&_[role=region]]:-mb-5 [&_[role=region]]:px-0">
          <ProductForm
            id={product.id}
            categories={categories}
            initial={{
              name: product.name.pt,
              slug: product.slug,
              categoryId: product.categoryId,
              description: product.description?.pt ?? "",
            }}
          />
        </Panel>
        <Panel>
          <h3 className="text-ink mb-3 text-[15px]/[22px] font-semibold">Fotografias</h3>
          <ProductPhotosField productId={product.id} photos={photos} />
          {!product.imageUrl && (
            <p className="text-steel mt-3 text-[13px]">
              Pode avançar sem fotografias; antes de publicar, o passo 6 lembra.
            </p>
          )}
        </Panel>
        <Panel className="lg:col-span-2">
          <h3 className="text-ink mb-3 text-[15px]/[22px] font-semibold">Modelo 3D</h3>
          <ModelField
            productId={product.id}
            initialUrl={product.modelGlbUrl}
            initialInfo={modelInfo}
            initialPaint={product.modelPaint}
          />
        </Panel>
        <Panel className="lg:col-span-2">
          <HasMeasuresControl
            productId={product.id}
            versionId={editable ? working!.id : null}
            hasMeasures={hasMeasures}
            problem={issues.some((issue) => issue.where.kind === "measures")}
            limits={systemLimits}
          />
        </Panel>
        {!product.archivedAt && (
          <section
            aria-labelledby="zona-de-perigo"
            className="border-danger-line bg-surface grid gap-3 rounded-[2px] border p-5 lg:col-span-2"
          >
            <h3 id="zona-de-perigo" className="text-ink text-[15px]/[22px] font-semibold">
              Zona de perigo
            </h3>
            <p className="text-steel max-w-[68ch] text-sm">
              Arquivar tira o produto da loja sem apagar nada: encomendas, orçamentos e versões
              ficam. Pode repô-lo quando quiser.
            </p>
            <div>
              <ArchiveProductButton
                productId={product.id}
                name={product.name.pt}
                published={Boolean(published)}
              />
            </div>
          </section>
        )}
      </div>
    );
  } else if (step === 2 || step === 3) {
    body = (
      <div className="grid gap-10">
        {advancedNotice}
        <CostsStep {...builderProps} source={step === 2 ? "material" : "labour"} />
      </div>
    );
  } else if (step === 4) {
    const { attached, available } = optionsStepData({
      rows: versionOptions,
      library,
      articles: builderSources.articles,
      size: sampleSize,
    });
    body = (
      <OptionsStep
        productId={product.id}
        versionId={editable ? working!.id : null}
        attached={attached}
        available={available}
        sampleLabel={sampleLabel(sampleSize)}
        hasMeasures={hasMeasures}
      />
    );
  } else if (step === 5) {
    body = <MeasuresStep {...builderProps} />;
  } else {
    body = (
      <div className="grid gap-12">
        {!editable ? (
          <Panel className="grid gap-2">
            <p className="text-ink-soft text-sm">
              Esta versão está na loja
              {published?.publishedAt ? ` desde ${formatDateTime(published.publishedAt)}` : ""}.
              Para mudar medidas, escolhas ou preço, carregue em Fazer alterações; a loja continua
              igual até publicar.
            </p>
          </Panel>
        ) : (
          <>
            <Section
              id="margens"
              title="Margens por decidir"
              count={marginIssue?.where.kind === "margin" ? marginIssue.where.items.length : 0}
              description="Sem margem, o preço não se calcula e o produto não se publica."
            >
              {marginIssue?.where.kind === "margin" ? (
                <ul className="bg-surface border-line divide-line-soft divide-y rounded-[2px] border px-4">
                  {marginIssue.where.items.map((item) => {
                    const link = fixLink({ kind: "margin", items: [item] });
                    return (
                      <li
                        key={`${item.lineIndex ?? "componente"}:${item.name}`}
                        className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-sm"
                      >
                        <span className="text-ink">
                          {item.name}
                          {item.lineIndex !== null && lines[item.lineIndex] && (
                            <span className="text-steel">
                              {" "}
                              · linha «{lines[item.lineIndex]!.line.label}»
                            </span>
                          )}
                          {item.lineKind === null && (
                            <span className="text-steel"> · componente de uma escolha</span>
                          )}
                        </span>
                        {link && (
                          <Link href={link.href} className="link-admin shrink-0">
                            Corrigir → {link.label}
                          </Link>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-steel text-sm">Todas as linhas têm margem.</p>
              )}
            </Section>

            {otherBlocking.length > 0 && (
              <Section
                id="bloqueios"
                title="Falta resolver"
                count={otherBlocking.length}
                description="Impedem publicar."
              >
                <ul className="bg-surface border-line divide-line-soft divide-y rounded-[2px] border px-4">
                  {otherBlocking.map((issue) => issueItem(issue))}
                </ul>
              </Section>
            )}
          </>
        )}

        <details
          id="combinacoes"
          className="group border-line border-t pt-4"
          open={rules.length > 0 && issues.some((issue) => issue.where.kind === "rule")}
        >
          <summary className="text-ink cursor-pointer text-[15px]/[22px] font-semibold select-none">
            Combinações impossíveis (avançado){" "}
            <span className="text-steel text-sm font-normal tabular-nums">
              {rules.length > 0 ? `· ${rules.length}` : "· nenhuma"}
            </span>
          </summary>
          <p className="text-steel mt-1 mb-6 max-w-[68ch] text-sm">
            Só se o produto tiver combinações que não se fabricam (ex.: inox só escovado ou polido).
            A maior parte dos produtos não precisa.
          </p>
          <RulesSection
            title="Combinações impossíveis (regras)"
            rules={rules}
            options={optionInfo}
            issuesByIndex={
              model
                ? ruleIssuesAt(model, rules.map(toRule), optionInfo)
                : new Map<number, string[]>()
            }
            scope={ruleScope}
            editable={editable}
          />
        </details>

        {editable && (
          <Section
            id="avisos"
            title="Convém ver antes de publicar"
            count={warnings.length}
            description="Não impedem publicar."
          >
            {warnings.length > 0 ? (
              <ul className="bg-warn-bg border-warn-line divide-warn-line/60 divide-y rounded-[2px] border px-4">
                {warnings.map((issue) => issueItem(issue))}
              </ul>
            ) : (
              <p className="text-steel text-sm">Sem avisos.</p>
            )}
          </Section>
        )}
      </div>
    );
  }

  // ── Rodapé: Anterior / Seguinte ────────────────────────────────────────
  const previous = step > 1 ? ((step - 1) as StepNumber) : null;
  const next = step < LAST_STEP ? ((step + 1) as StepNumber) : null;
  const canAdvance = current.complete;
  const footer = (
    <nav
      aria-label="Passo anterior e seguinte"
      className="border-line mt-12 flex flex-wrap items-center justify-between gap-4 border-t pt-5"
    >
      {previous ? (
        <Button asChild variant="outline">
          <Link href={hrefOf(previous)}>
            <ArrowLeft aria-hidden strokeWidth={1.75} />
            Anterior: {stepTitle(previous)}
          </Link>
        </Button>
      ) : (
        <span />
      )}
      {next ? (
        <div className="ml-auto flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
          {!canAdvance && current.missing.length > 0 && (
            <p id="falta-passo" className="text-danger text-sm font-medium">
              Falta: {current.missing.join("; ")}
            </p>
          )}
          {canAdvance ? (
            <Button asChild variant={editable ? "default" : "outline"}>
              <Link href={hrefOf(next)}>
                Seguinte: {stepTitle(next)}
                <ArrowRight aria-hidden strokeWidth={1.75} />
              </Link>
            </Button>
          ) : (
            <Button disabled aria-describedby="falta-passo">
              Seguinte: {stepTitle(next)}
              <ArrowRight aria-hidden strokeWidth={1.75} />
            </Button>
          )}
        </div>
      ) : (
        <div className="ml-auto flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
          <Button asChild variant="ghost">
            <a href={previewHref} target="_blank" rel="noopener">
              Ver como o cliente
              <ArrowUpRight aria-hidden strokeWidth={1.75} />
            </a>
          </Button>
          {editable
            ? (publishButton ?? (
                <>
                  <p id="falta-passo" className="text-danger text-sm font-medium">
                    Falta resolver {plural(pendingCount, "coisa", "coisas")}
                  </p>
                  <Button disabled aria-describedby="falta-passo">
                    Publicar na loja
                  </Button>
                </>
              ))
            : draftForm("default")}
        </div>
      )}
    </nav>
  );

  // Com materiais já há preço: o exemplo acompanha a partir do passo 2.
  const showSample = model && priced && step >= 2;

  return (
    <PageBody>
      <InlineEditGroup>
        <div id="produto-cabecalho">
          <PageHeader
            crumbs={[{ href: "/admin/produtos", label: "Produtos" }]}
            leading={
              <Link
                href={hrefOf(1)}
                className="focus-visible:ring-amber-ink shrink-0 rounded-[2px] outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                aria-label={product.imageUrl ? "Ver a imagem" : "Carregar imagem"}
              >
                {product.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- miniatura do R2, já recortada pelo foco
                  <img
                    src={product.imageUrl}
                    alt=""
                    className="border-line size-14 rounded-[2px] border object-cover"
                    style={{ objectPosition: objectPosition(product.imageFocus) }}
                  />
                ) : (
                  <span className="border-warn-line bg-warn-bg text-warn flex size-14 flex-col items-center justify-center gap-0.5 rounded-[2px] border text-[11px] font-medium">
                    <ImageOff aria-hidden className="size-4" strokeWidth={1.75} />
                    Sem imagem
                  </span>
                )}
              </Link>
            }
            title={product.name.pt}
            status={
              <>
                {product.archivedAt ? (
                  <StatusBadge tone="quiet">Arquivado</StatusBadge>
                ) : (
                  <VersionStatusBadge status={shown.status as VersionStatus} />
                )}
              </>
            }
            description={
              <>
                {category?.label ?? "Sem categoria"} · versão {shown.version}
                {working &&
                  published &&
                  !product.archivedAt &&
                  ` · Na loja: versão ${published.version}`}
                {!published && " · Ainda não está na loja"}
                {!working && published?.publishedAt && !product.archivedAt && (
                  <> · Na loja desde {formatDateTime(published.publishedAt)}</>
                )}
                {product.archivedAt && <> · Arquivado a {formatDateTime(product.archivedAt)}</>}
              </>
            }
            actions={
              <>
                <Button asChild variant="ghost">
                  <a href={previewHref} target="_blank" rel="noopener">
                    Ver como o cliente
                    <ArrowUpRight aria-hidden strokeWidth={1.75} />
                  </a>
                </Button>
                {shopHref && (
                  <Button asChild variant="ghost">
                    <a href={shopHref} target="_blank" rel="noopener">
                      Ver na loja
                      <ArrowUpRight aria-hidden strokeWidth={1.75} />
                    </a>
                  </Button>
                )}
                {draftForm("default")}
              </>
            }
            className="mb-4"
          />
        </div>

        <SectionNav
          steps={navSteps}
          headerId="produto-cabecalho"
          current={current.id}
          label="Passos do assistente"
        />

        <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
          <div className="min-w-0">
            <div className="mb-6 grid gap-3">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 className="text-ink text-lg/[26px] font-semibold">
                  <span className="text-steel tabular-nums">{step}.</span> {current.title}
                </h2>
                <Link href={`${base}?vista=avancado`} className="link-admin ml-auto text-sm">
                  Avançado: fórmulas
                </Link>
              </div>
              <p className="text-steel max-w-[68ch] text-sm">{STEP_INTRO[step]}</p>
              {product.archivedAt && (
                <Notice
                  tone="info"
                  title="Este produto está arquivado"
                  action={<RestoreProductButton productId={product.id} />}
                >
                  Não aparece na loja
                  {published ? `; ao repor, volta com a versão ${published.version}` : ""}.
                </Notice>
              )}
              {blockedNotice && <Notice tone="warn">{blockedNotice}</Notice>}
              {!editable && (
                <Notice tone="info" action={draftForm("outline")}>
                  Esta é a versão que os clientes veem; aqui só se lê. Para mudar, carregue em Fazer
                  alterações: a loja continua igual até publicar.
                </Notice>
              )}
              {editable && published && step > 1 && (
                <p className="text-steel text-[13px]">
                  Está a mexer numa cópia. A loja continua a mostrar a versão {published.version}{" "}
                  até publicar.
                </p>
              )}
            </div>
            {editable && step < LAST_STEP && current.blocking.length > 0 && (
              <Notice
                tone={stepStatus(current, editable) === "problem" ? "danger" : "warn"}
                title={
                  current.blocking.length === 1
                    ? "Para avançar, falta isto"
                    : `Para avançar, faltam ${current.blocking.length} coisas`
                }
                className="mb-6"
              >
                <ul className="grid gap-1">
                  {current.blocking.map((issue) => {
                    const link = fixLink(issue.where);
                    return (
                      <li key={issue.message}>
                        {named(issue.message)}
                        {link && (
                          <>
                            {" "}
                            <Link
                              href={link.href}
                              className="font-medium underline underline-offset-4"
                            >
                              Corrigir → {link.label}
                            </Link>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </Notice>
            )}
            {body}
            {footer}
          </div>

          {showSample && (
            <SamplePrice
              versionId={shown.id}
              options={optionInfo.map((option) => ({
                key: option.key,
                name: option.name,
                type: option.type,
                values: option.values.map((value) => ({ key: value.key, label: value.label })),
              }))}
              initialInput={input}
              initialResult={preview}
              stamp={stampOf(model)}
              lineAnchors={lines.map(({ line }) => `linha-${line.id}`)}
            />
          )}
        </div>
      </InlineEditGroup>
    </PageBody>
  );
}
