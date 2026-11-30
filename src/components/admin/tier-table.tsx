"use client";

/**
 * Tabela de escalões («até 10 m² → 80 €; até 20 m² → 140 €; acima → 200 €») e o
 * campo que guarda ao sair. Genérica: serve as linhas de custo do produto
 * (quantidade em h, m, un.…) e o preço dos valores das opções (custo em €).
 */
import { useState } from "react";
import { Plus, X } from "lucide-react";
import { cn } from "cn";
import { fieldClass } from "@/components/admin/field";
import { Button } from "@/components/ui/button";
import { MAX_TIERS } from "@/lib/pricing/builder";

/** Campos mais baixos, para tabelas densas. */
export const smallField = "h-9 md:text-sm";

/** Texto que guarda ao sair do campo (ou com Enter) se mudou; Esc repõe. */
export function BlurInput({
  value,
  onCommit,
  className,
  disabled,
  ...rest
}: Omit<React.ComponentProps<"input">, "value" | "onChange"> & {
  value: string;
  onCommit: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setDraft(value);
  }
  return (
    <input
      {...rest}
      value={draft}
      disabled={disabled}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => draft.trim() !== value.trim() && onCommit(draft)}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          // Num formulário, Enter grava o campo e não envia o formulário.
          event.preventDefault();
          (event.target as HTMLInputElement).blur();
        }
        if (event.key === "Escape") setDraft(value);
      }}
      className={cn(fieldClass, className)}
    />
  );
}

/** Um escalão como o Bruno o escreve (vírgula ou ponto). */
export type TierBandDraft = { upTo: string; quantity: string };

export interface TierDraft {
  bands: TierBandDraft[];
  above: string;
}

/** Colunas da tabela: até [15] m² → [2] h [×]. Cabe em 390 px. */
const TIER_ROW =
  "grid grid-cols-[1.75rem_4.5rem_1.75rem_0.75rem_4.5rem_minmax(1.75rem,max-content)_2.25rem] items-center gap-x-1.5";

export function TierTable({
  draft,
  basisUnit,
  unit,
  quantityHeader,
  quantityName,
  label,
  disabled,
  invalid,
  errorId,
  onChange,
  className,
}: {
  draft: TierDraft;
  /** Unidade do tamanho: «m²» ou «m». */
  basisUnit: string;
  /** Unidade da quantidade: «€», «h», «un.»… (pode ser vazia). */
  unit: string;
  /** Cabeçalho da coluna da quantidade: «horas», «quantidade», «custo». */
  quantityHeader: string;
  /** Nome da quantidade para leitores de ecrã: «Quantidade», «Custo». */
  quantityName: string;
  /** De quê são os escalões (para leitores de ecrã): «Preto», «Base: Chapa». */
  label: string;
  disabled: boolean;
  /** Campos com erro: "bands.0.upTo", "bands.0.quantity", "above". */
  invalid: ReadonlySet<string>;
  /** Id da lista de erros, ligada aos campos com erro por aria-describedby. */
  errorId: string;
  onChange: (next: TierDraft) => void;
  className?: string;
}) {
  const [focusNew, setFocusNew] = useState(false);
  const last = [...draft.bands].reverse().find((band) => band.upTo.trim() !== "")?.upTo;
  const setBand = (index: number, patch: Partial<TierBandDraft>) =>
    onChange({
      bands: draft.bands.map((band, i) => (i === index ? { ...band, ...patch } : band)),
      above: draft.above,
    });
  const u = unit ? ` em ${unit}` : "";
  const invalidProps = (bad: boolean) =>
    bad ? { "aria-invalid": true as const, "aria-describedby": errorId } : {};
  return (
    <div role="group" aria-label={`Escalões de ${label}`} className={cn("grid gap-1.5", className)}>
      <div className={cn(TIER_ROW, "text-steel text-xs")}>
        <span className="col-span-3">tamanho</span>
        <span />
        <span className="col-span-2">{quantityHeader}</span>
      </div>
      {draft.bands.map((band, index) => (
        <div key={index} className={cn(TIER_ROW, "text-sm")}>
          <span className="text-steel">até</span>
          <BlurInput
            value={band.upTo}
            inputMode="decimal"
            aria-label={`Até quantos ${basisUnit}, escalão ${index + 1}`}
            {...invalidProps(invalid.has(`bands.${index}.upTo`))}
            autoFocus={focusNew && index === draft.bands.length - 1}
            disabled={disabled}
            className={cn(smallField, "w-full text-right tabular-nums")}
            onCommit={(upTo) => setBand(index, { upTo })}
          />
          <span className="text-steel">{basisUnit}</span>
          <span aria-hidden className="text-steel">
            →
          </span>
          <BlurInput
            value={band.quantity}
            inputMode="decimal"
            aria-label={`${quantityName}${u}, escalão ${index + 1}`}
            {...invalidProps(invalid.has(`bands.${index}.quantity`))}
            disabled={disabled}
            className={cn(smallField, "w-full text-right tabular-nums")}
            onCommit={(quantity) => setBand(index, { quantity })}
          />
          <span className="text-steel">{unit}</span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Tirar o escalão ${index + 1}`}
            title="Tirar este escalão"
            disabled={disabled || draft.bands.length <= 1}
            onClick={() =>
              onChange({ bands: draft.bands.filter((_, i) => i !== index), above: draft.above })
            }
          >
            <X aria-hidden className="size-4" />
          </Button>
        </div>
      ))}
      <div className={cn(TIER_ROW, "text-sm")}>
        <span className="text-steel col-span-3">
          acima de {last ?? "…"} {basisUnit}
        </span>
        <span aria-hidden className="text-steel">
          →
        </span>
        <BlurInput
          value={draft.above}
          inputMode="decimal"
          aria-label={`${quantityName}${u} acima do último escalão`}
          {...invalidProps(invalid.has("above"))}
          disabled={disabled}
          className={cn(smallField, "w-full text-right tabular-nums")}
          onCommit={(above) => onChange({ bands: draft.bands, above })}
        />
        <span className="text-steel">{unit}</span>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="justify-self-start"
        disabled={disabled || draft.bands.length >= MAX_TIERS}
        onClick={() => {
          setFocusNew(true);
          onChange({
            bands: [...draft.bands, { upTo: "", quantity: draft.above }],
            above: draft.above,
          });
        }}
      >
        <Plus aria-hidden className="size-4" /> Acrescentar escalão
      </Button>
    </div>
  );
}
