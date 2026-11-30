"use client";

/**
 * Passos do assistente que não são linhas de custo: «Leva largura e altura?»
 * (passo 1) e as cores e opções da biblioteca (passo 4). Cada clique guarda
 * logo, como no resto do assistente.
 */
import Link from "next/link";
import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, ArrowUpRight, Plus, Trash2 } from "lucide-react";
import { cn } from "cn";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { Notice } from "@/components/admin/notice";
import { SearchSelect } from "@/components/admin/search-select";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import {
  attachLibraryOptionAction,
  moveChoiceOptionAction,
  removeDivisionAction,
  setHasMeasuresAction,
  setOfferedValuesAction,
} from "../builder-actions";
import { HAS_MEASURES_CHOICES } from "../forms";
import { useRun } from "./builder";

// ── Passo 1: «Leva largura e altura?» ──────────────────────────────────────

export function HasMeasuresControl({
  productId,
  versionId,
  hasMeasures,
  problem,
  limits,
}: {
  productId: string;
  /** null = só leitura (versão publicada). */
  versionId: string | null;
  hasMeasures: boolean;
  /** A versão diz que leva, mas falta L ou H (ex.: tiradas no Avançado). */
  problem: boolean;
  /** Limites já escritos («largura 500–6000 mm, altura 500–3000 mm»); null = nenhum. */
  limits: string | null;
}) {
  const run = useRun();
  const [pending, start] = useTransition();
  // Passar a «Não» com limites escritos perde-os: pede confirmação (as setas do
  // teclado mudam o rádio logo).
  const [asking, setAsking] = useState(false);
  const pick = (next: boolean) => {
    if (!next && limits) setAsking(true);
    else change(next);
  };
  const change = (next: boolean) =>
    start(async () => {
      setAsking(false);
      await run(
        () => setHasMeasuresAction(productId, versionId!, next),
        next
          ? "A largura e a altura estão no produto. Os limites escrevem-se no passo 5."
          : "O produto ficou sem largura e altura.",
      );
    });
  return (
    <fieldset className="grid gap-2" disabled={!versionId || pending}>
      <legend className="text-ink mb-1.5 text-[15px]/[22px] font-semibold">
        Leva largura e altura?
      </legend>
      {HAS_MEASURES_CHOICES.map((choice) => {
        const value = choice.value === "sim";
        return (
          <label
            key={choice.value}
            className={cn(
              "border-line has-[:checked]:border-ink flex cursor-pointer items-start gap-3 rounded-[2px] border px-3 py-2.5",
              (!versionId || pending) && "cursor-default opacity-70",
            )}
          >
            <input
              type="radio"
              name="leva-medidas"
              checked={hasMeasures === value}
              onChange={() => pick(value)}
              className="mt-1 size-4"
            />
            <span className="grid gap-0.5">
              <span className="text-ink text-sm font-medium">{choice.label}</span>
              <span className="text-steel text-[13px]">{choice.detail}</span>
            </span>
          </label>
        );
      })}
      {asking && (
        <Notice
          tone="warn"
          action={
            <span className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => change(false)}
                autoFocus
              >
                Tirar a largura e a altura
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setAsking(false)}>
                Não
              </Button>
            </span>
          }
        >
          Tirar a largura e a altura deste produto? Perdem-se os limites escritos ({limits}); se
          voltar a «Sim», escrevem-se de novo no passo 5.
        </Notice>
      )}
      {problem && versionId && (
        <Notice
          tone="warn"
          action={
            <Button type="button" variant="outline" size="sm" onClick={() => change(true)}>
              Repor a largura e a altura
            </Button>
          }
        >
          O produto leva largura e altura, mas falta uma delas ou deixou de ser obrigatória.
        </Notice>
      )}
      {pending && <p className="text-steel text-[13px]">A guardar…</p>}
    </fieldset>
  );
}

// ── Passo 4: cores e opções da biblioteca ──────────────────────────────────

export interface OptionsStepValue {
  id: string;
  label: string;
  offered: boolean;
  isDefault: boolean;
  /** Arquivado na biblioteca: só aparece se ainda estiver oferecido. */
  archived: boolean;
  /** «até 10 m² 80 €; …», «sem custo extra» ou «artigo do ERP: Motor». */
  price: string;
  /** O que custa no tamanho de exemplo (null = sem custo extra). */
  sample: string | null;
  /** O valor não tem preço para este produto (bloqueia a publicação). */
  sampleProblem: boolean;
}

export interface OptionsStepOption {
  productOptionId: string;
  optionId: string;
  name: string;
  type: "choice" | "boolean";
  /** Margem da opção em percentagem («35»); null = por escrever. */
  margin: string | null;
  /** Algum valor oferecido tem preço próprio (sem margem, não se publica). */
  priced: boolean;
  /**
   * Divisão antiga deste produto (do construtor anterior), não da biblioteca: os
   * custos estão em linhas do Avançado, não no preço de cada valor.
   */
  own: boolean;
  values: OptionsStepValue[];
}

export function OptionsStep({
  productId,
  versionId,
  attached,
  available,
  sampleLabel,
  hasMeasures,
}: {
  productId: string;
  versionId: string | null;
  attached: OptionsStepOption[];
  available: { id: string; label: string; hint: string }[];
  /** «tamanho de exemplo, 4 × 2,5 m (10 m²)» ou «produto sem medidas». */
  sampleLabel: string;
  /** O produto leva largura e altura (passo 1). */
  hasMeasures: boolean;
}) {
  const run = useRun();
  const editable = versionId !== null;
  return (
    <div className="grid gap-8">
      {attached.length === 0 ? (
        <p className="text-steel text-sm">
          {hasMeasures
            ? "Ainda sem opções. Junte as que o cliente escolhe (cor, motorização…); se o produto não tem escolhas, avance."
            : "Ainda sem opções. Este produto não leva largura e altura: precisa de pelo menos uma opção aqui, ou de uma medida no passo 5, antes de publicar."}
        </p>
      ) : (
        <div className="grid gap-4">
          {attached.map((option, index) => (
            <OptionCard
              key={option.productOptionId}
              productId={productId}
              versionId={versionId}
              option={option}
              first={index === 0}
              last={index === attached.length - 1}
              sampleLabel={sampleLabel}
              run={run}
            />
          ))}
        </div>
      )}
      {editable && (
        <AttachOption productId={productId} versionId={versionId} available={available} run={run} />
      )}
    </div>
  );
}

type Run = ReturnType<typeof useRun>;

function OptionCard({
  productId,
  versionId,
  option,
  first,
  last,
  sampleLabel,
  run,
}: {
  productId: string;
  versionId: string | null;
  option: OptionsStepOption;
  first: boolean;
  last: boolean;
  sampleLabel: string;
  run: Run;
}) {
  const editable = versionId !== null;
  const [pending, start] = useTransition();
  const offered = option.values.filter((value) => value.offered);
  const chosen = offered.find((value) => value.isDefault) ?? offered[0];
  const save = (allowed: string[], defaultId: string | null) =>
    start(async () => {
      await run(() =>
        setOfferedValuesAction(productId, versionId!, option.productOptionId, allowed, defaultId),
      );
    });
  const toggle = (id: string, on: boolean) => {
    const ids = option.values
      .filter((value) => (value.id === id ? on : value.offered))
      .map((value) => value.id);
    save(ids, chosen?.id ?? null);
  };
  const move = (direction: -1 | 1) =>
    start(async () => {
      await run(() =>
        moveChoiceOptionAction(productId, versionId!, option.productOptionId, direction),
      );
    });
  const shown = option.values.filter((value) => !value.archived || value.offered);

  return (
    <article
      className="border-line bg-surface rounded-[2px] border"
      aria-label={`Opção ${option.name}`}
    >
      <header className="border-line-soft flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-3">
        <h3 className="text-ink text-[15px]/[22px] font-semibold">{option.name}</h3>
        <span className="text-steel text-[13px]">
          {option.type === "choice" ? "Escolha" : "Sim/não"} ·{" "}
          {option.own ? "divisão antiga deste produto (custos no Avançado)" : "da biblioteca"}
        </span>
        {option.margin !== null ? (
          <StatusBadge tone="quiet">margem {option.margin} %</StatusBadge>
        ) : (
          option.priced && <StatusBadge tone="warn">sem margem</StatusBadge>
        )}
        <span className="ml-auto flex items-center gap-1">
          {!option.own && (
            <Button asChild variant="ghost" size="sm">
              <Link href={`/admin/opcoes/${option.optionId}`} target="_blank" rel="noopener">
                Preços na biblioteca
                <ArrowUpRight aria-hidden className="size-3.5" />
              </Link>
            </Button>
          )}
          {editable && (
            <>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={first || pending}
                aria-label={`Subir ${option.name}`}
                onClick={() => move(-1)}
              >
                <ArrowUp aria-hidden className="size-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={last || pending}
                aria-label={`Descer ${option.name}`}
                onClick={() => move(1)}
              >
                <ArrowDown aria-hidden className="size-4" />
              </Button>
              <ConfirmButton
                label={<Trash2 aria-hidden className="size-4" />}
                ariaLabel={`Retirar ${option.name} deste produto`}
                question={`Retirar «${option.name}» deste produto?`}
                consequence={
                  option.own
                    ? "A divisão e as linhas de custo dos seus valores saem deste produto."
                    : "A opção continua na biblioteca; só sai deste produto."
                }
                confirmLabel="Retirar"
                type="button"
                onConfirm={() =>
                  void run(() =>
                    removeDivisionAction(productId, versionId!, option.productOptionId),
                  )
                }
              />
            </>
          )}
        </span>
      </header>
      {option.priced && option.margin === null && (
        <p className="text-warn px-4 pt-3 text-[13px]">
          Os preços desta opção são custo: falta a margem da opção. Escreva-a na biblioteca (pode
          avançar e decidir antes de publicar).
        </p>
      )}
      {option.type === "boolean" ? (
        <div className="grid gap-1 px-4 py-3 text-[13px]">
          <p className="text-steel">O cliente marca sim ou não. Vem desmarcada.</p>
          <p className="text-warn font-medium">
            Não acrescenta nada ao preço. Para cobrar (ex.: fechadura elétrica), use uma escolha
            «Sem / Com» com preço em cada valor, ou uma conta no Avançado.
          </p>
        </div>
      ) : (
        <>
          <p className="text-steel px-4 pt-3 text-xs">
            Marque o que o produto oferece e o que vem escolhido. Preço no {sampleLabel}:
          </p>
          <ul className="divide-line-soft divide-y">
            {shown.map((value) => (
              <li
                key={value.id}
                className="grid gap-x-4 gap-y-1 px-4 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
              >
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <label className="flex min-w-40 items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={value.offered}
                      disabled={!editable || pending}
                      onChange={(event) => toggle(value.id, event.target.checked)}
                      className="size-4"
                    />
                    <span className={cn("text-ink font-medium", !value.offered && "text-steel")}>
                      {value.label}
                    </span>
                    {value.archived && <StatusBadge tone="quiet">arquivado</StatusBadge>}
                  </label>
                  {value.offered && (
                    <label className="text-steel flex items-center gap-1.5 text-[13px]">
                      <input
                        type="radio"
                        name={`escolhido-${option.productOptionId}`}
                        checked={chosen?.id === value.id}
                        disabled={!editable || pending}
                        onChange={() =>
                          save(
                            offered.map((entry) => entry.id),
                            value.id,
                          )
                        }
                        className="size-3.5"
                      />
                      vem escolhido
                    </label>
                  )}
                </div>
                <div className="text-[13px] sm:text-right">
                  <span className="text-steel">{value.price}</span>
                  {value.sample && (
                    <span
                      className={cn(
                        "block tabular-nums",
                        value.sampleProblem ? "text-danger font-medium" : "text-ink",
                      )}
                    >
                      {value.sample}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {shown.length === 0 && (
            <p className="text-danger px-4 py-3 text-[13px] font-medium">
              A opção não tem valores na biblioteca. Acrescente-os em Opções.
            </p>
          )}
        </>
      )}
    </article>
  );
}

function AttachOption({
  productId,
  versionId,
  available,
  run,
}: {
  productId: string;
  versionId: string;
  available: { id: string; label: string; hint: string }[];
  run: Run;
}) {
  const [optionId, setOptionId] = useState("");
  const [resetKey, setResetKey] = useState(0);
  const [pending, start] = useTransition();
  return (
    <form
      className="border-line-strong bg-surface grid gap-3 rounded-[2px] border border-dashed px-4 py-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!optionId) return;
        start(async () => {
          const ok = await run(
            () => attachLibraryOptionAction(productId, versionId, optionId),
            "Opção junta ao produto, com todos os valores oferecidos.",
          );
          if (ok) {
            setOptionId("");
            setResetKey((key) => key + 1);
          }
        });
      }}
    >
      <p className="text-ink font-semibold">Juntar opção da biblioteca</p>
      <p className="text-steel text-[13px]">
        As cores e as outras escolhas fazem-se em Opções, já com o preço de cada valor. Aqui
        escolhe-se quais o produto oferece.
      </p>
      {available.length === 0 ? (
        <p className="text-steel text-sm">
          Não há mais opções de escolha na biblioteca.{" "}
          <Link href="/admin/opcoes/nova" className="link-admin">
            Criar opção nova
          </Link>
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1 basis-64">
            <SearchSelect
              key={resetKey}
              name="optionId"
              ariaLabel="Opção da biblioteca"
              placeholder="Escolher opção (ex.: Cor)…"
              emptyText="Nenhuma opção com esse nome."
              options={available.map((option) => ({
                value: option.id,
                label: option.label,
                hint: option.hint,
              }))}
              onValueChange={setOptionId}
            />
          </div>
          <Button type="submit" variant="outline" disabled={!optionId} pending={pending}>
            <Plus aria-hidden className="size-4" /> Juntar ao produto
          </Button>
        </div>
      )}
      {available.length > 0 && (
        <Link href="/admin/opcoes/nova" className="link-admin justify-self-start text-sm">
          Criar opção nova na biblioteca
        </Link>
      )}
    </form>
  );
}
