"use client";

/**
 * Bloco «Preço» de um valor de opção: sem custo extra, preço próprio (escalões
 * de m² em € de CUSTO e/ou o valor fixo para produtos sem medidas) ou um artigo do
 * ERP. Vai para o formulário do valor em campos escondidos (`priceMode`, `cost`
 * em JSON, `materialId`) e mostra, ao lado, o que o motor cobra num produto de
 * exemplo, com a margem da opção.
 */
import { useId, useState } from "react";
import { cn } from "cn";
import { Notice } from "@/components/admin/notice";
import { SearchSelect, type SearchSelectOption } from "@/components/admin/search-select";
import {
  BlurInput,
  smallField,
  type TierBandDraft,
  TierTable,
} from "@/components/admin/tier-table";
import { formatEuros } from "@/lib/money";
import { fractionToPercent } from "@/lib/percent";
import { parseBuilderNumber } from "@/lib/pricing/builder";
import {
  type OptionCost,
  optionCostSchema,
  PREVIEW_SIZE,
  previewOptionCost,
  type ValuePriceMode,
} from "@/lib/pricing/option-cost";

const comma = (value: string) => value.replace(".", ",");

const MODES: { value: ValuePriceMode; label: string; detail: string }[] = [
  { value: "none", label: "Sem custo extra", detail: "Ex.: a cor de série." },
  {
    value: "area",
    label: "Preço próprio (por m² e/ou fixo)",
    detail:
      "Escalões de m² para produtos com medidas e um valor fixo para os que não levam medidas; a margem da opção vai por cima.",
  },
  {
    value: "erp",
    label: "Artigo do ERP",
    detail: "Soma 1 unidade de um artigo do Odoo, com a margem do próprio artigo (ex.: um motor).",
  },
];

interface Draft {
  mode: ValuePriceMode;
  bands: TierBandDraft[];
  above: string;
  flat: string;
  materialId: string;
}

function initialDraft(cost: OptionCost | null, costInvalid: boolean, materialId: string): Draft {
  // Preço gravado ilegível: abre em «Preço próprio» vazio (guardar assim é recusado),
  // nunca em «Sem custo extra», que o apagaria sem aviso.
  if (costInvalid && !cost) {
    return {
      mode: "area",
      bands: [{ upTo: "", quantity: "" }],
      above: "",
      flat: "",
      materialId: "",
    };
  }
  if (cost) {
    return {
      mode: "area",
      bands: cost.bands.length
        ? cost.bands.map((band) => ({ upTo: comma(band.upTo), quantity: comma(band.cost) }))
        : [{ upTo: "", quantity: "" }],
      above: cost.above === null ? "" : comma(cost.above),
      flat: cost.flat === null ? "" : comma(cost.flat),
      materialId: "",
    };
  }
  return {
    mode: materialId ? "erp" : "none",
    bands: [{ upTo: "", quantity: "" }],
    above: "",
    flat: "",
    materialId,
  };
}

/**
 * O custo como vai para o servidor: os escalões vazios saem (com as posições
 * originais, para pôr o erro no campo certo); sem nenhum escalão nem «acima»,
 * fica só o valor para produtos sem medidas. `skip`: escalões a deixar de fora
 * só na validação ao vivo (acabados de acrescentar, com o «até» por escrever).
 */
function costPayload(draft: Draft, skip: ReadonlySet<number> = new Set()) {
  const kept = draft.bands
    .map((band, index) => ({ band, index }))
    .filter(({ index }) => !skip.has(index))
    .filter(({ band }) => band.upTo.trim() !== "" || band.quantity.trim() !== "");
  return {
    payload: {
      bands: kept.map(({ band }) => ({ upTo: band.upTo, cost: band.quantity })),
      above: draft.above,
      flat: draft.flat,
    },
    indexOf: kept.map(({ index }) => index),
  };
}

/** "4" / "2,55" (m) → mm inteiros; inválido ou fora de 0,01–100 m → null. */
function metresToMm(input: string): number | null {
  const parsed = parseBuilderNumber(input, "");
  if (!parsed) return null;
  const mm = Math.round(Number(parsed) * 1000);
  return mm >= 10 && mm <= 100_000 ? mm : null;
}

const showArea = (widthMm: number, heightMm: number) =>
  comma(String(Math.round((widthMm * heightMm) / 100) / 10_000));

export function PriceBlock({
  formId,
  valueLabel,
  initialCost,
  costInvalid,
  initialMaterialId,
  materials,
  optionMargin,
  errors,
  onChange,
}: {
  formId: string;
  valueLabel: string;
  initialCost: OptionCost | null;
  /** O preço gravado já não passa nas regras: abre em «Preço próprio» com um aviso. */
  costInvalid: boolean;
  initialMaterialId: string;
  /** Artigos do ERP (sem a entrada «Nenhum»). */
  materials: SearchSelectOption[];
  /** Margem gravada da opção (fração); null = por decidir. */
  optionMargin: string | null;
  /** Erros vindos do servidor: `cost`, `materialId`. */
  errors: Record<string, string>;
  /** Para o formulário saber que há alterações por guardar (botões não disparam input). */
  onChange: () => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<Draft>(() =>
    initialDraft(initialCost, costInvalid, initialMaterialId),
  );
  // Os erros dos escalões só aparecem depois de mexer neles (ou de o servidor recusar).
  const [touched, setTouched] = useState(false);
  // Escalões acabados de acrescentar cujo «até» ainda não foi escrito: não contam
  // como erro (nem tiram a pré-visualização) até o Bruno sair desse campo.
  const [fresh, setFresh] = useState<ReadonlySet<number>>(new Set());
  const [size, setSize] = useState({
    width: comma(String(PREVIEW_SIZE.widthMm / 1000)),
    height: comma(String(PREVIEW_SIZE.heightMm / 1000)),
  });
  const update = (patch: Partial<Draft>, touch = true) => {
    setDraft((current) => ({ ...current, ...patch }));
    if (touch) setTouched(true);
    onChange();
  };

  /** Mudanças da tabela: acrescentar não marca erros; tirar e escrever acertam os «frescos». */
  const changeTiers = (next: { bands: TierBandDraft[]; above: string }) => {
    const before = draft.bands;
    if (next.bands.length > before.length) {
      setFresh(new Set([...fresh, before.length]));
      update(next, false);
      return;
    }
    if (next.bands.length < before.length) {
      // `filter` mantém os objetos: o primeiro diferente é o que saiu.
      let removed = next.bands.findIndex((band, i) => band !== before[i]);
      if (removed === -1) removed = next.bands.length;
      setFresh(
        new Set([...fresh].filter((i) => i !== removed).map((i) => (i > removed ? i - 1 : i))),
      );
    } else {
      setFresh(new Set([...fresh].filter((i) => next.bands[i]?.upTo === before[i]?.upTo)));
    }
    update(next);
  };

  const { payload } = costPayload(draft);
  // Depois de o servidor recusar, mostra tudo (incluindo os escalões frescos).
  const skip = errors.cost
    ? new Set<number>()
    : new Set([...fresh].filter((i) => draft.bands[i]?.upTo.trim() === ""));
  const { payload: checked, indexOf } = costPayload(draft, skip);
  const parsed = draft.mode === "area" ? optionCostSchema.safeParse(checked) : null;
  const issues = parsed && !parsed.success ? parsed.error.issues : [];
  const showErrors = touched || Boolean(errors.cost);
  // O servidor usa o mesmo schema: as mensagens daqui são as dele, sempre atuais.
  const messages = showErrors ? [...new Set(issues.map((issue) => issue.message))] : [];
  // Caminhos do schema («bands.0.cost», «flat») → campos da tabela («bands.2.quantity»).
  const invalid = new Set(
    showErrors
      ? issues.map((issue) => {
          const [first, index, field] = issue.path;
          if (first === "bands" && typeof index === "number") {
            return `bands.${indexOf[index] ?? index}.${field === "cost" ? "quantity" : String(field)}`;
          }
          return issue.path.join(".");
        })
      : [],
  );
  // Sem escalões nenhuns, o erro «escreva os escalões» marca o primeiro.
  if (showErrors && issues.some((issue) => issue.path.join(".") === "bands")) {
    invalid.add("bands.0.upTo");
  }
  const errorId = `${id}-erros`;
  const cost = parsed?.success ? parsed.data : null;
  const widthMm = metresToMm(size.width);
  const heightMm = metresToMm(size.height);
  const withMeasures =
    cost && widthMm && heightMm
      ? previewOptionCost(cost, optionMargin, { widthMm, heightMm })
      : null;
  const withoutMeasures = cost ? previewOptionCost(cost, optionMargin, null) : null;
  const marginText = optionMargin === null ? null : `${fractionToPercent(optionMargin)} %`;

  const priceText = (preview: ReturnType<typeof previewOptionCost>) => {
    if (!preview.ok) return null;
    return (
      <>
        custo <span className="font-mono">{formatEuros(preview.costCents)}</span> → preço{" "}
        {preview.priceCents === null ? (
          <span className="text-warn">falta a margem da opção (em Dados, acima)</span>
        ) : (
          <>
            <span className="text-ink font-mono font-medium">
              {formatEuros(preview.priceCents)}
            </span>{" "}
            ({marginText}) sem IVA
          </>
        )}
      </>
    );
  };

  return (
    <fieldset className="grid gap-3" aria-describedby={messages.length ? errorId : undefined}>
      <legend className="text-ink mb-1.5 text-sm font-medium">Preço</legend>
      <input type="hidden" name="priceMode" value={draft.mode} />
      {draft.mode === "area" && <input type="hidden" name="cost" value={JSON.stringify(payload)} />}

      <div className="grid gap-2 sm:grid-cols-3">
        {MODES.map((mode) => (
          <label
            key={mode.value}
            className={cn(
              "bg-surface border-line hover:border-line-strong relative grid cursor-pointer content-start gap-0.5 rounded-[2px] border p-3 pl-9 transition-colors duration-150",
              "has-[:checked]:border-ink has-[:checked]:ring-ink has-[:checked]:ring-1",
              "has-[:focus-visible]:ring-amber-ink has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-offset-2",
            )}
          >
            <input
              type="radio"
              name={`${formId}-preco`}
              value={mode.value}
              checked={draft.mode === mode.value}
              onChange={() => update({ mode: mode.value }, false)}
              className="absolute top-[0.95rem] left-3 size-4"
            />
            <span className="text-ink text-sm font-semibold">{mode.label}</span>
            <span className="text-steel text-[13px]/[18px]">{mode.detail}</span>
          </label>
        ))}
      </div>

      {draft.mode === "area" && (
        <div className="grid gap-4">
          {costInvalid && !initialCost && (
            <Notice tone="warn" title="O preço gravado está estragado">
              Já não cumpre as regras dos escalões, por isso não se mostra. Escreva-o de novo ou
              escolha outra forma de preço: enquanto não o fizer, este valor não se guarda.
            </Notice>
          )}
          <TierTable
            draft={{ bands: draft.bands, above: draft.above }}
            basisUnit="m²"
            unit="€"
            quantityHeader="custo"
            quantityName="Custo"
            label={valueLabel}
            disabled={false}
            invalid={invalid}
            errorId={errorId}
            onChange={changeTiers}
          />
          <label className="grid max-w-xs gap-1.5 text-sm">
            <span className="text-ink font-medium">Produto sem medidas</span>
            <span className="flex items-center gap-1.5">
              <BlurInput
                value={draft.flat}
                inputMode="decimal"
                placeholder="—"
                aria-invalid={invalid.has("flat") || undefined}
                aria-describedby={cn(`${id}-sem-medidas`, invalid.has("flat") && errorId)}
                className={cn(smallField, "w-24 text-right tabular-nums")}
                onCommit={(flat) => update({ flat })}
              />
              <span className="text-steel">€</span>
            </span>
            <span id={`${id}-sem-medidas`} className="text-steel text-[13px]/[18px]">
              Custo nos produtos que não levam largura e altura (ex.: caixas de correio). Vazio =
              este valor não serve esses produtos.
            </span>
          </label>

          {/* Região viva sempre montada: só o conteúdo muda, para ser anunciado. */}
          <ul
            id={errorId}
            aria-live="polite"
            className={cn("text-danger grid gap-0.5 text-[13px]", !messages.length && "hidden")}
          >
            {messages.map((message) => (
              <li key={message}>{message}</li>
            ))}
            {messages.length > 0 && <li className="text-steel">O valor só se guarda sem erros.</li>}
          </ul>

          {cost && (
            // O tamanho de exemplo não é do valor: não marca o formulário como alterado nem o envia.
            <div
              onInput={(event) => event.stopPropagation()}
              onChange={(event) => event.stopPropagation()}
              onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
              className="bg-surface-alt/40 border-line-soft grid gap-2 rounded-[2px] border p-3 text-[13px]/[20px]"
            >
              <p className="text-ink font-medium">Pré-visualização</p>
              <div className="text-ink-soft flex flex-wrap items-center gap-x-1.5 gap-y-1">
                <span>Produto de</span>
                <label>
                  <span className="sr-only">Largura de exemplo, em metros</span>
                  <input
                    value={size.width}
                    onChange={(event) => setSize({ ...size, width: event.target.value })}
                    inputMode="decimal"
                    aria-invalid={widthMm === null || undefined}
                    className={cn(
                      "border-line-strong h-8 w-16 rounded-[2px] border bg-white px-2 text-right tabular-nums",
                      "focus-visible:ring-amber-ink outline-none focus-visible:ring-2 aria-invalid:border-2 aria-invalid:border-error",
                    )}
                  />
                </label>
                <span>×</span>
                <label>
                  <span className="sr-only">Altura de exemplo, em metros</span>
                  <input
                    value={size.height}
                    onChange={(event) => setSize({ ...size, height: event.target.value })}
                    inputMode="decimal"
                    aria-invalid={heightMm === null || undefined}
                    className={cn(
                      "border-line-strong h-8 w-16 rounded-[2px] border bg-white px-2 text-right tabular-nums",
                      "focus-visible:ring-amber-ink outline-none focus-visible:ring-2 aria-invalid:border-2 aria-invalid:border-error",
                    )}
                  />
                </label>
                <span>m</span>
                {widthMm && heightMm ? (
                  <span>
                    = <span className="font-mono">{showArea(widthMm, heightMm)} m²</span> →{" "}
                    {withMeasures?.ok ? (
                      priceText(withMeasures)
                    ) : (
                      <span className="text-warn">
                        sem escalões: este valor só serve produtos sem medidas
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="text-danger">escreva a largura e a altura em metros</span>
                )}
              </div>
              <p className="text-ink-soft" data-testid="preview-sem-medidas">
                Produto sem medidas →{" "}
                {withoutMeasures?.ok ? (
                  priceText(withoutMeasures)
                ) : (
                  <span className="text-steel">
                    não serve (sem valor para produtos sem medidas)
                  </span>
                )}
              </p>
            </div>
          )}
        </div>
      )}

      {draft.mode === "erp" && (
        <div className="grid gap-1.5 text-sm">
          <SearchSelect
            name="materialId"
            options={materials}
            defaultValue={draft.materialId}
            placeholder="Escolher artigo do Odoo…"
            emptyText="Nenhum artigo com esse nome."
            ariaLabel={`Artigo do ERP de ${valueLabel}`}
            invalid={Boolean(errors.materialId)}
            onValueChange={(materialId) => update({ materialId })}
          />
          <span className="text-steel text-[13px]/[18px]">
            Ex.: escolher «Motorizado» soma o custo do kit de motor ao preço.
          </span>
          {errors.materialId && (
            <span className="text-danger text-[13px]/[18px]" role="alert">
              {errors.materialId}
            </span>
          )}
        </div>
      )}
    </fieldset>
  );
}
