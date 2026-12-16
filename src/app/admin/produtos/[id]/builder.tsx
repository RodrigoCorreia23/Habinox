"use client";

/**
 * Peças do assistente de produto: as linhas de custo que o produto leva sempre
 * (passo 2, materiais do Odoo; passo 3, mão de obra), cada uma com o artigo,
 * como conta (uma vez, por m², largura, altura ou perímetro, linear ou por
 * escalões) e a margem; e as medidas (passo 5): só os limites da largura e da
 * altura do sistema e, se fizer falta, outras medidas. Cada campo guarda
 * sozinho ao sair dele.
 */
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { Plus, Ruler, Trash2, TriangleAlert } from "lucide-react";
import { cn } from "cn";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { fieldClass } from "@/components/admin/field";
import { SearchSelect } from "@/components/admin/search-select";
import { Notice } from "@/components/admin/notice";
import { StatusBadge } from "@/components/admin/status-badge";
import {
  BlurInput,
  smallField,
  type TierBandDraft,
  TierTable,
} from "@/components/admin/tier-table";
import { useToast } from "@/components/admin/toaster";
import { Button } from "@/components/ui/button";
import { centsToEuroInput, costToInput } from "@/lib/money";
import { fractionToPercent } from "@/lib/percent";
import {
  BASIS_LABEL,
  BASIS_NEEDS,
  BASES,
  type Basis,
  type BuilderSpec,
  describeQuantity,
  linearStartQuantity,
  parseBuilderNumber,
  type MeasureBounds,
  TIER_BASES,
  TIER_LABEL,
  type TierBasis,
  tierRange,
  tierSpecSchema,
  unusedTiersWarning,
} from "@/lib/pricing/builder";
import type { BuilderCost, BuilderData, BuilderDivision } from "@/server/catalog/builder";
import {
  addDivisionAction,
  type BuilderState,
  type CostPayload,
  removeBaseLineAction,
  removeDivisionAction,
  saveBaseLineAction,
  updateDivisionAction,
} from "../builder-actions";

export interface BuilderSources {
  articles: {
    id: string;
    name: string;
    code: string;
    unit: string;
    cost: string;
    family: string | null;
  }[];
  sectors: { id: string; name: string; rateCents: number }[];
}

interface Ctx {
  productId: string;
  versionId: string | null;
  sources: BuilderSources;
  hasWidth: boolean;
  hasHeight: boolean;
  /** Mín./máx. da largura e da altura, para avisar de escalões que nunca se aplicam. */
  bounds: MeasureBounds;
  run: (action: () => Promise<BuilderState>, success?: string) => Promise<boolean>;
  /** Assistente: só artigos do Odoo ("material") ou só mão de obra ("sector"). */
  only?: BuilderCost["source"];
}

const small = smallField;

export function useRun(): Ctx["run"] {
  const router = useRouter();
  const { toast } = useToast();
  return async (action, success) => {
    let result: BuilderState;
    try {
      result = await action();
    } catch {
      // Falha inesperada no servidor (a transação já fez rollback): avisa, não rebenta.
      result = { ok: false };
    }
    if (!result.ok) {
      toast({ tone: "danger", message: result.message ?? "Não foi possível guardar" });
      return false;
    }
    if (success) toast({ tone: "ok", message: success });
    router.refresh();
    return true;
  };
}

// ── Custo (artigo, como conta, margem) ──────────────────────────────────────

type Band = TierBandDraft;

/** O que o editor guarda enquanto o Bruno escreve: os dois modos ao mesmo tempo. */
interface CostDraft extends CostPayload {
  mode: "linear" | "tiers";
  bands: Band[];
  above: string;
}

const comma = (value: string) => value.replace(".", ",");

function costPayload(cost: BuilderCost | null): CostDraft {
  const spec = cost?.spec;
  const margin = cost?.margin ? fractionToPercent(cost.margin) : "";
  const common = { source: cost?.source ?? "material", itemId: cost?.itemId ?? "", margin };
  if (spec?.mode === "tiers") {
    return {
      ...common,
      mode: "tiers",
      basis: spec.basis,
      factor: "1",
      fixed: "",
      bands: spec.bands.map((band) => ({
        upTo: comma(band.upTo),
        quantity: comma(band.quantity),
      })),
      above: comma(spec.above),
    };
  }
  return {
    ...common,
    mode: "linear",
    basis: spec?.basis ?? "one",
    factor: spec ? comma(spec.factor) : "1",
    fixed: spec && Number(spec.fixed) !== 0 ? comma(spec.fixed) : "",
    bands: [],
    above: "",
  };
}

const tierInput = (draft: CostDraft) => ({
  mode: "tiers" as const,
  basis: draft.basis,
  bands: draft.bands,
  above: draft.above,
});

/** Valor do seletor «Como conta»: "area" (linear) ou "tiers:area" (por escalões). */
const howValue = (draft: CostDraft) =>
  draft.mode === "tiers" ? `tiers:${draft.basis}` : draft.basis;

function CostFields({
  ctx,
  cost,
  onSave,
  label,
}: {
  ctx: Ctx;
  cost: BuilderCost | null;
  onSave: (payload: CostPayload) => Promise<boolean>;
  /** Para leitores de ecrã: «Preto», «Base: Chapa». */
  label: string;
}) {
  const id = useId();
  const [payload, setPayload] = useState<CostDraft>(() => ({
    ...costPayload(cost),
    ...(!cost && ctx.only ? { source: ctx.only } : {}),
  }));
  const [pending, startTransition] = useTransition();
  const disabled = !ctx.versionId || pending;
  const save = (next: CostDraft) => {
    setPayload(next);
    if (!next.itemId) return;
    // Escalões incompletos ou fora de ordem: mostra o erro e espera, não grava.
    if (next.mode === "tiers" && !tierSpecSchema.safeParse(tierInput(next)).success) return;
    startTransition(async () => {
      await onSave(next);
    });
  };
  const options = [
    ...(ctx.only === "sector" ? [] : ctx.sources.articles).map((article) => ({
      value: `material:${article.id}`,
      label: article.name,
      hint: `${article.code} · ${costToInput(article.cost)} €/${article.unit}${article.family ? ` · ${article.family}` : ""}`,
    })),
    ...(ctx.only === "material" ? [] : ctx.sources.sectors).map((sector) => ({
      value: `sector:${sector.id}`,
      label: `Mão de obra: ${sector.name}`,
      hint: `${centsToEuroInput(sector.rateCents)} €/h`,
    })),
  ];
  const unit =
    payload.source === "sector"
      ? "h"
      : (ctx.sources.articles.find((a) => a.id === payload.itemId)?.unit ?? "");
  const unavailable = (basis: Basis) =>
    BASIS_NEEDS[basis].some((v) => (v === "L" ? !ctx.hasWidth : !ctx.hasHeight));
  const marginMissing = Boolean(payload.itemId) && payload.margin.trim() === "";
  const tiers = payload.mode === "tiers";
  const tierErrorId = `${id}-escaloes-erro`;
  const parsedTiers = tiers ? tierSpecSchema.safeParse(tierInput(payload)) : null;
  const tierErrors = parsedTiers?.success
    ? []
    : [...new Set(parsedTiers?.error.issues.map((issue) => issue.message) ?? [])];
  const invalid = new Set(
    parsedTiers?.success ? [] : (parsedTiers?.error.issues.map((i) => i.path.join(".")) ?? []),
  );
  const tierWarning =
    parsedTiers?.success && ctx.versionId
      ? unusedTiersWarning(parsedTiers.data, tierRange(parsedTiers.data.basis, ctx.bounds))
      : null;
  // Só descreve números que se podem gravar (ex.: «0,3 + 2» no fixo não é um número).
  const linearFactor = parseBuilderNumber(payload.factor, "1");
  const linearFixed = parseBuilderNumber(payload.fixed, "0");
  const spec: BuilderSpec | null = tiers
    ? parsedTiers?.success
      ? parsedTiers.data
      : null
    : linearFactor !== null && linearFixed !== null
      ? { basis: payload.basis as Basis, factor: linearFactor, fixed: linearFixed }
      : null;

  const changeHow = (value: string) => {
    if (value.startsWith("tiers:")) {
      const basis = value.slice("tiers:".length);
      // Ao passar a escalões, propõe um escalão com a quantidade atual (com as
      // medidas mínimas, onde cai o primeiro escalão).
      const start =
        payload.mode === "tiers"
          ? payload.above || "1"
          : linearStartQuantity(
              {
                basis: payload.basis as Basis,
                factor: parseBuilderNumber(payload.factor, "1") ?? "1",
                fixed: parseBuilderNumber(payload.fixed, "0") ?? "0",
              },
              ctx.bounds,
            ).replace(".", ",");
      save({
        ...payload,
        mode: "tiers",
        basis,
        bands: payload.bands.length ? payload.bands : [{ upTo: "", quantity: start }],
        above: payload.above || start,
      });
      return;
    }
    save({ ...payload, mode: "linear", basis: value });
  };

  return (
    <div className="grid gap-2 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1.75fr)_6rem] sm:items-start">
      <div className="min-w-0">
        <span className="text-steel mb-1 block text-xs sm:hidden">Artigo</span>
        <SearchSelect
          key={`${payload.source}:${payload.itemId}`}
          name={`${id}-item`}
          ariaLabel={
            ctx.only === "material"
              ? `Artigo de ${label}`
              : ctx.only === "sector"
                ? `Mão de obra de ${label}`
                : `Artigo ou mão de obra de ${label}`
          }
          placeholder={
            ctx.only === "material"
              ? "Escolher artigo do Odoo…"
              : ctx.only === "sector"
                ? "Escolher secção da oficina…"
                : "Escolher artigo do Odoo ou mão de obra…"
          }
          emptyText="Nada com esse nome."
          defaultValue={payload.itemId ? `${payload.source}:${payload.itemId}` : ""}
          options={options}
          onValueChange={(value) => {
            const [source, itemId] = value.split(":") as ["material" | "sector", string];
            save({ ...payload, source, itemId });
          }}
          className={cn(disabled && "pointer-events-none opacity-60")}
        />
      </div>
      <div
        className={cn(
          "grid min-w-0 gap-2",
          tiers
            ? "grid-cols-1"
            : payload.basis === "one"
              ? "grid-cols-[4.5rem_minmax(0,1fr)]"
              : "grid-cols-[4.5rem_minmax(0,1fr)_4.5rem]",
        )}
      >
        <span className="text-steel col-span-full -mb-1 block text-xs sm:hidden">Quantidade</span>
        {!tiers && (
          <label className="relative">
            <span className="sr-only">Quantos, para {label}</span>
            <BlurInput
              value={payload.factor}
              inputMode="decimal"
              disabled={disabled}
              className={cn(small, "w-full pr-6 text-right tabular-nums")}
              onCommit={(factor) => save({ ...payload, factor })}
            />
            <span
              aria-hidden
              className="text-steel pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs"
            >
              ×
            </span>
          </label>
        )}
        <label>
          <span className="sr-only">Como conta, para {label}</span>
          <select
            value={howValue(payload)}
            disabled={disabled}
            onChange={(event) => changeHow(event.target.value)}
            className={cn(fieldClass, small, "w-full")}
          >
            {/* Sem largura e altura só há «uma vez» (e o que a linha já tinha, para se ver). */}
            {BASES.filter((basis) => !unavailable(basis) || howValue(payload) === basis).map(
              (basis) => (
                <option key={basis} value={basis} disabled={unavailable(basis)}>
                  {BASIS_LABEL[basis]}
                  {unavailable(basis) ? " — o produto não leva medidas" : ""}
                </option>
              ),
            )}
            {TIER_BASES.filter(
              (basis: TierBasis) => !unavailable(basis) || howValue(payload) === `tiers:${basis}`,
            ).map((basis: TierBasis) => (
              <option key={`tiers:${basis}`} value={`tiers:${basis}`} disabled={unavailable(basis)}>
                por escalões de {TIER_LABEL[basis]}
                {unavailable(basis) ? " — o produto não leva medidas" : ""}
              </option>
            ))}
          </select>
        </label>
        {!tiers && payload.basis !== "one" && (
          <label className="relative" title="Quantidade fixa somada (ex.: 2 m de sobra)">
            <span className="sr-only">Mais uma quantidade fixa, para {label}</span>
            <span
              aria-hidden
              className="text-steel pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-xs"
            >
              +
            </span>
            <BlurInput
              value={payload.fixed}
              inputMode="decimal"
              placeholder="0"
              disabled={disabled}
              className={cn(small, "w-full pl-5 text-right tabular-nums")}
              onCommit={(fixed) => save({ ...payload, fixed })}
            />
          </label>
        )}
      </div>
      <label className="relative">
        <span className="text-steel mb-1 block text-xs sm:hidden">Margem</span>
        <span className="sr-only">Margem de {label}, em percentagem</span>
        <BlurInput
          value={payload.margin}
          inputMode="decimal"
          placeholder="margem"
          aria-invalid={marginMissing || undefined}
          disabled={disabled}
          className={cn(
            small,
            "w-full pr-7 text-right tabular-nums",
            marginMissing && "border-warn-line bg-warn-bg",
          )}
          onCommit={(margin) => save({ ...payload, margin })}
        />
        <span
          aria-hidden
          className="text-steel pointer-events-none absolute right-2 bottom-2.5 text-xs"
        >
          %
        </span>
      </label>
      {tiers && (
        <TierTable
          draft={payload}
          basisUnit={payload.basis === "area" ? "m²" : "m"}
          unit={unit}
          quantityHeader={unit === "h" ? "horas" : "quantidade"}
          quantityName="Quantidade"
          label={label}
          disabled={disabled}
          invalid={invalid}
          errorId={tierErrorId}
          onChange={(next) => save({ ...payload, ...next })}
          className="sm:col-span-3"
        />
      )}
      {/* Região viva sempre montada nos escalões: só o conteúdo muda, para ser anunciado. */}
      {tiers && (
        <ul
          id={tierErrorId}
          aria-live="polite"
          className={cn(
            "text-danger grid gap-0.5 text-xs sm:col-span-3",
            !tierErrors.length && "hidden",
          )}
        >
          {tierErrors.map((message) => (
            <li key={message}>{message}</li>
          ))}
          {payload.itemId && tierErrors.length > 0 && (
            <li className="text-steel">Os escalões só se guardam sem erros.</li>
          )}
        </ul>
      )}
      {tierWarning && (
        <p className="text-warn flex gap-1.5 text-xs sm:col-span-3">
          <TriangleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          {tierWarning}
        </p>
      )}
      {payload.itemId && (spec || marginMissing || pending) && (
        <p className="text-steel text-xs sm:col-span-3">
          {spec && describeQuantity(spec, unit)}
          {marginMissing && (
            <span className="text-warn">
              {spec ? " · " : ""}falta a margem: sem ela o produto não se publica
            </span>
          )}
          {pending && " · a guardar…"}
        </p>
      )}
    </div>
  );
}

// ── Base do produto ─────────────────────────────────────────────────────────

function BaseSection({ ctx, base: all }: { ctx: Ctx; base: BuilderData["base"] }) {
  const base = ctx.only ? all.filter((line) => line.source === ctx.only) : all;
  const [adding, setAdding] = useState(base.length === 0);
  const [newLabel, setNewLabel] = useState("");
  const examples =
    ctx.only === "material"
      ? "Nome (ex.: Quadro, Chapa, Rodízios)"
      : ctx.only === "sector"
        ? "Nome (ex.: Fabrico, Pintura, Montagem)"
        : "Nome (ex.: Quadro, Chapa, Serralharia)";
  return (
    <div className="grid gap-3">
      {base.length === 0 && !ctx.versionId && <p className="text-steel text-sm">Nada na base.</p>}
      {base.length > 0 && (
        <ul className="border-line bg-surface divide-line-soft divide-y rounded-[2px] border">
          {base.map((line) => (
            <li
              key={line.lineId}
              id={`linha-${line.lineId}`}
              className="grid scroll-mt-32 gap-2 px-4 py-3"
            >
              <div className="flex items-center gap-2">
                <BlurInput
                  value={line.label}
                  aria-label="Nome desta linha da base"
                  disabled={!ctx.versionId}
                  className={cn(small, "text-ink font-medium md:w-72")}
                  onCommit={(label) =>
                    void ctx.run(() =>
                      saveBaseLineAction(
                        ctx.productId,
                        ctx.versionId!,
                        line.lineId,
                        label,
                        costPayload(line),
                      ),
                    )
                  }
                />
                {ctx.versionId && (
                  <ConfirmButton
                    label={<Trash2 aria-hidden className="size-4" />}
                    ariaLabel={`Tirar ${line.label}`}
                    question={`Tirar «${line.label}» da base?`}
                    confirmLabel="Tirar"
                    type="button"
                    onConfirm={() =>
                      void ctx.run(() =>
                        removeBaseLineAction(ctx.productId, ctx.versionId!, line.lineId),
                      )
                    }
                    className="ml-auto"
                  />
                )}
              </div>
              <CostFields
                ctx={ctx}
                cost={line}
                label={`Base: ${line.label}`}
                onSave={(payload) =>
                  ctx.run(() =>
                    saveBaseLineAction(
                      ctx.productId,
                      ctx.versionId!,
                      line.lineId,
                      line.label,
                      payload,
                    ),
                  )
                }
              />
            </li>
          ))}
        </ul>
      )}
      {ctx.versionId &&
        (adding ? (
          <div className="border-line-strong bg-surface grid gap-2 rounded-[2px] border border-dashed px-4 py-3">
            <input
              value={newLabel}
              onChange={(event) => setNewLabel(event.target.value)}
              placeholder={examples}
              aria-label="Nome da nova linha da base"
              className={cn(fieldClass, small, "md:w-72")}
            />
            <CostFields
              ctx={ctx}
              cost={null}
              label="nova linha da base"
              onSave={async (payload) => {
                const ok = await ctx.run(() =>
                  saveBaseLineAction(ctx.productId, ctx.versionId!, null, newLabel, payload),
                );
                if (ok) {
                  setNewLabel("");
                  setAdding(false);
                }
                return ok;
              }}
            />
            <p className="text-steel text-xs">
              {ctx.only === "sector"
                ? "Escolha a secção para criar a linha; depois a margem."
                : "Escolha o artigo para criar a linha; depois a margem."}
            </p>
          </div>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="justify-self-start"
            onClick={() => setAdding(true)}
          >
            <Plus aria-hidden className="size-4" />{" "}
            {ctx.only === "sector"
              ? "Acrescentar mão de obra"
              : ctx.only === "material"
                ? "Acrescentar material"
                : "Acrescentar à base"}
          </Button>
        ))}
    </div>
  );
}

// ── Passos 2 e 3: o que o produto leva sempre ──────────────────────────────

function measureBounds(divisions: BuilderDivision[]): MeasureBounds {
  const side = (role: "width" | "height") => {
    const division = divisions.find((d) => d.type === "dimension" && d.role === role);
    return division ? { min: division.min, max: division.max } : null;
  };
  return { L: side("width"), H: side("height") };
}

interface StepProps {
  productId: string;
  /** Versão em preparação; null = só leitura. */
  versionId: string | null;
  data: BuilderData;
  sources: BuilderSources;
  /** «Leva largura e altura?» da versão. */
  hasMeasures: boolean;
}

function useCtx(props: StepProps, only?: BuilderCost["source"]): Ctx {
  const run = useRun();
  return {
    productId: props.productId,
    versionId: props.versionId,
    sources: props.sources,
    hasWidth: props.data.hasWidth,
    hasHeight: props.data.hasHeight,
    bounds: measureBounds(props.data.divisions),
    run,
    only,
  };
}

/** Passos 2 e 3 do assistente: as linhas de material (artigos do Odoo) ou de mão de obra. */
export function CostsStep({ source, ...props }: StepProps & { source: "material" | "labour" }) {
  const labour = source === "labour";
  const ctx = useCtx(props, labour ? "sector" : "material");
  return (
    <section id="preco" aria-labelledby="base-titulo" className="grid scroll-mt-28 gap-3">
      <div>
        <h3 id="base-titulo" className="text-ink text-[15px]/[22px] font-semibold">
          {labour ? "Mão de obra que leva sempre" : "Materiais que leva sempre"}{" "}
          <span className="text-steel text-sm font-normal">· o cliente não vê</span>
        </h3>
        <p className="text-steel mt-1 max-w-[68ch] text-sm">
          {labour
            ? "Cada linha: a secção da oficina, quantas horas e a margem."
            : "Cada linha: o artigo do Odoo, quanto leva e a margem."}{" "}
          {props.hasMeasures
            ? "A quantidade pode contar por m², pela largura, pela altura ou pelo perímetro (linear ou por escalões). Os limites das medidas escrevem-se no passo 5; até lá o preço de exemplo usa um tamanho de 4 × 2,5 m (10 m²)."
            : "O produto não leva medidas: cada linha conta uma vez."}
        </p>
      </div>
      <BaseSection ctx={ctx} base={props.data.base} />
    </section>
  );
}

// ── Passo 5: medidas ───────────────────────────────────────────────────────

const LIMIT_LABEL = { min: "Mínimo", max: "Máximo", step: "Passo" } as const;

function LimitFields({
  ctx,
  division,
  editable,
}: {
  ctx: Ctx;
  division: BuilderDivision;
  editable: boolean;
}) {
  const update = (patch: Parameters<typeof updateDivisionAction>[3]) =>
    void ctx.run(() =>
      updateDivisionAction(ctx.productId, ctx.versionId!, division.productOptionId, patch),
    );
  const missing = (field: "min" | "max") => division[field] === null;
  return (
    // Colunas de 7rem no mínimo, tantas quantas couberem: a coluna do passo 5 é
    // estreita num portátil (1280 px) e uma grelha fixa de 3 cortava «8000» em «800».
    // O passo («de quanto em quanto») está explicado no texto do passo 5.
    <div className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] items-end gap-3">
      {(["min", "max", "step"] as const).map((field) => (
        <label key={field} className="grid gap-1 text-[13px]">
          <span className="text-steel">{LIMIT_LABEL[field]}</span>
          <span className="relative">
            <BlurInput
              value={division[field] === null ? "" : String(division[field])}
              inputMode="numeric"
              aria-label={`${LIMIT_LABEL[field]} da ${division.name}, em mm`}
              aria-invalid={(field !== "step" && missing(field)) || undefined}
              disabled={!editable}
              className={cn(
                small,
                "w-full pr-10 text-right tabular-nums",
                field !== "step" && missing(field) && "border-warn-line bg-warn-bg",
              )}
              onCommit={(value) => update({ [field]: value })}
            />
            <span
              aria-hidden
              className="text-steel pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs"
            >
              mm
            </span>
          </span>
        </label>
      ))}
    </div>
  );
}

function SystemMeasure({ ctx, division }: { ctx: Ctx; division: BuilderDivision }) {
  const editable = Boolean(ctx.versionId);
  const noLimits = division.min === null || division.max === null;
  return (
    <article className="border-line bg-surface grid gap-3 rounded-[2px] border px-4 py-4">
      <header className="flex flex-wrap items-center gap-2">
        <Ruler aria-hidden className="text-steel size-4" strokeWidth={1.75} />
        <h3 className="text-ink text-[15px]/[22px] font-semibold">{division.name}</h3>
        <StatusBadge tone="quiet">do sistema · {division.role === "width" ? "L" : "H"}</StatusBadge>
        {noLimits && <StatusBadge tone="warn">faltam os limites</StatusBadge>}
      </header>
      <LimitFields ctx={ctx} division={division} editable={editable} />
    </article>
  );
}

function ExtraMeasure({ ctx, division }: { ctx: Ctx; division: BuilderDivision }) {
  const editable = Boolean(ctx.versionId);
  return (
    <li className="grid gap-3 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <BlurInput
          value={division.name}
          aria-label={`Nome da medida ${division.name}`}
          disabled={!editable || !division.owned}
          className={cn(small, "text-ink min-w-40 flex-1 font-medium sm:max-w-72")}
          onCommit={(name) =>
            void ctx.run(() =>
              updateDivisionAction(ctx.productId, ctx.versionId!, division.productOptionId, {
                name,
              }),
            )
          }
        />
        {editable && (
          <ConfirmButton
            label={<Trash2 aria-hidden className="size-4" />}
            ariaLabel={`Tirar a medida ${division.name}`}
            question={`Tirar a medida «${division.name}» deste produto?`}
            confirmLabel="Tirar"
            type="button"
            onConfirm={() =>
              void ctx.run(() =>
                removeDivisionAction(ctx.productId, ctx.versionId!, division.productOptionId),
              )
            }
            className="ml-auto"
          />
        )}
      </div>
      {division.type === "dimension" ? (
        <LimitFields ctx={ctx} division={division} editable={editable} />
      ) : (
        <p className="text-steel text-[13px]">Número: os limites mudam-se no Avançado.</p>
      )}
    </li>
  );
}

function AddMeasure({ ctx }: { ctx: Ctx }) {
  const [name, setName] = useState("");
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!name.trim()) return;
        if (
          await ctx.run(() => addDivisionAction(ctx.productId, ctx.versionId!, name, "dimension"))
        )
          setName("");
      }}
    >
      <input
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="Nome que o cliente lê (ex.: Profundidade)"
        aria-label="Nome da nova medida"
        className={cn(fieldClass, small, "min-w-48 flex-1 sm:max-w-80")}
      />
      <Button type="submit" variant="outline" size="sm">
        <Plus aria-hidden className="size-4" /> Acrescentar medida
      </Button>
    </form>
  );
}

/**
 * Passo 5 do assistente: só limites. A largura (L) e a altura (H) são do
 * sistema (criadas no passo 1): aqui só se escreve o mínimo, o máximo e o passo.
 * Outras medidas (ex.: profundidade) são opcionais.
 */
export function MeasuresStep(props: StepProps) {
  const ctx = useCtx(props);
  const isMeasure = (d: BuilderDivision) => d.type === "dimension" || d.type === "number";
  const system = (["width", "height"] as const).flatMap((role) =>
    props.data.divisions.filter((d) => d.type === "dimension" && d.role === role),
  );
  const extras = props.data.divisions.filter(
    (d) => isMeasure(d) && !(d.type === "dimension" && d.role !== "other"),
  );
  return (
    <section aria-label="Medidas" className="grid gap-8">
      {props.hasMeasures ? (
        <div className="grid gap-3">
          <p className="text-steel max-w-[68ch] text-sm">
            O cliente escreve a largura e a altura em mm, dentro destes limites. O m² dos materiais
            e das cores é sempre largura × altura.
          </p>
          {system.length < 2 && (
            <Notice tone="warn">
              Falta a largura ou a altura. Reponha-as no passo 1 («Leva largura e altura?»).
            </Notice>
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            {system.map((division) => (
              <SystemMeasure key={division.productOptionId} ctx={ctx} division={division} />
            ))}
          </div>
        </div>
      ) : (
        <Notice tone="info">
          Este produto não leva largura e altura (passo 1): não há limites a escrever. As cores e
          opções usam o valor fixo para produtos sem medidas.
        </Notice>
      )}

      <div className="grid gap-3">
        <div>
          <h3 className="text-ink text-[15px]/[22px] font-semibold">
            Outras medidas <span className="text-steel text-sm font-normal">· opcional</span>
          </h3>
          <p className="text-steel mt-1 max-w-[68ch] text-sm">
            Medidas que o cliente também tem de escrever (ex.: profundidade), para a oficina. Não
            mudam o m² nem o preço: só contam no preço com uma conta no Avançado.
          </p>
        </div>
        {extras.length > 0 && (
          <ul className="border-line bg-surface divide-line-soft divide-y rounded-[2px] border">
            {extras.map((division) => (
              <ExtraMeasure key={division.productOptionId} ctx={ctx} division={division} />
            ))}
          </ul>
        )}
        {props.versionId && <AddMeasure ctx={ctx} />}
      </div>
    </section>
  );
}
