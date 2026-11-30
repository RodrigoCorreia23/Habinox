/**
 * Blocos do editor de produto partilhados pela vista «Avançado» (page.tsx) e
 * pelo assistente (wizard-view.tsx): a lista de regras do produto e o diálogo
 * de publicar. Assim as duas vistas não divergem.
 */
import Link from "next/link";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import type { OptionInfo } from "@/components/admin/conditions-editor";
import { describeRule } from "@/components/admin/describe-rule";
import { PriceTicket } from "@/components/admin/price-ticket";
import { RuleForm } from "@/components/admin/rule-form";
import { Section } from "@/components/admin/section";
import { Button } from "@/components/ui/button";
import { formatEuros } from "@/lib/money";
import type { RuleRow } from "@/server/catalog/rules";
import { removeRuleAction } from "../../rule-actions";
import { confirmAndPublishAction } from "../actions";
import type { computePreview } from "../preview";
import { AddRow, InlineEditRow, OpenRowButton, StaticRow } from "./inline-edit-row";

/** Lista de linhas com o aspeto de painel (sem painel dentro de painel). */
export function RowList({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <ul
      aria-label={label}
      className="bg-surface border-line divide-line-soft divide-y rounded-[2px] border"
    >
      {children}
    </ul>
  );
}

/** Zona de perigo dentro de uma linha aberta: à esquerda, longe de Guardar e das setas. */
export function DangerZone({ children }: { children: React.ReactNode }) {
  return (
    <div data-danger className="border-line-soft mt-5 border-t pt-4">
      {children}
    </div>
  );
}

type LibraryRuleRow = Pick<RuleRow, "id" | "conditions" | "effect" | "message">;

export function RulesSection({
  rules,
  libraryRules,
  options,
  issuesByIndex,
  scope,
  editable,
  id = "regras",
  title = "Regras",
  description = "Combinações que não se fazem, ou que mudam o que o cliente pode escolher.",
}: {
  rules: RuleRow[];
  /** Regras da biblioteca que usam as opções deste produto. */
  libraryRules: LibraryRuleRow[];
  options: OptionInfo[];
  issuesByIndex: Map<number, string[]>;
  /** Produto e versão das regras; null = sem versão. */
  scope: { productId: string; versionId: string } | null;
  editable: boolean;
  id?: string;
  title?: string;
  description?: string;
}) {
  const optionCount = options.length;
  const values = rules.map((rule) => ({
    conditions: rule.conditions,
    effect: rule.effect,
    message: rule.message?.pt ?? "",
  }));
  return (
    <Section
      id={id}
      title={title}
      count={rules.length}
      description={description}
      actions={
        editable &&
        optionCount > 0 && <OpenRowButton rowId="nova-regra">Acrescentar regra</OpenRowButton>
      }
    >
      {rules.length === 0 && (
        <p className="text-steel mb-3 text-sm">
          {optionCount === 0
            ? "Primeiro acrescente opções: as regras dependem delas."
            : "Sem regras: o cliente pode combinar tudo."}
        </p>
      )}
      {rules.length > 0 && (
        <RowList label="Regras do produto">
          {rules.map((rule, index) => {
            const sentence = describeRule(values[index]!, options);
            const ruleIssues = issuesByIndex.get(index) ?? [];
            const summary = (
              <>
                <span className="text-ink">{sentence}</span>
                {ruleIssues.length > 0 && (
                  <span className="text-danger block text-[13px]/[18px] font-medium">
                    ! {ruleIssues[0]}
                  </span>
                )}
              </>
            );
            if (!editable || !scope)
              return <StaticRow key={rule.id} id={`regra-${rule.id}`} summary={summary} />;
            return (
              <InlineEditRow
                key={rule.id}
                id={`regra-${rule.id}`}
                label={`regra ${index + 1}`}
                summary={summary}
                problem={false}
                dangerLabel="Apagar regra…"
                cleanOnSubmit
              >
                <RuleForm
                  scope={scope}
                  ruleId={rule.id}
                  initial={values[index]!}
                  options={options}
                  issues={ruleIssues}
                />
                <DangerZone>
                  <form action={removeRuleAction.bind(null, scope, rule.id)}>
                    <ConfirmButton
                      label="Apagar regra"
                      question="Apagar esta regra?"
                      consequence={`«${sentence}» deixa de valer neste produto.`}
                      confirmLabel="Apagar"
                    />
                  </form>
                </DangerZone>
              </InlineEditRow>
            );
          })}
        </RowList>
      )}
      {editable && scope && optionCount > 0 && (
        <AddRow id="nova-regra" label="Nova regra">
          <RuleForm
            scope={scope}
            ruleId={null}
            initial={{
              conditions: [],
              effect: { type: "restrict", option: "", values: [] },
              message: "",
            }}
            options={options}
          />
        </AddRow>
      )}
      <div className="mt-6">
        <h3 className="text-ink text-[15px]/[22px] font-semibold">
          Também se aplicam (da biblioteca)
        </h3>
        {libraryRules.length > 0 ? (
          <ul className="text-ink-soft mt-2 grid list-disc gap-1 pl-5 text-sm">
            {libraryRules.map((rule) => (
              <li key={rule.id}>
                {describeRule(
                  {
                    conditions: rule.conditions,
                    effect: rule.effect,
                    message: rule.message?.pt ?? "",
                  },
                  options,
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-steel mt-1 text-sm">
            Nenhuma regra da biblioteca usa as opções deste produto.
          </p>
        )}
        <p className="mt-2 text-[13px]">
          <Link href="/admin/opcoes/regras" className="link-admin">
            Ver as regras da biblioteca
          </Link>
        </p>
      </div>
    </Section>
  );
}

type Preview = ReturnType<typeof computePreview>;

/** Publicar, com o preço do exemplo antes → depois e as diferenças para a versão da loja. */
export function PublishDialog({
  productId,
  productName,
  working,
  published,
  preview,
  before,
  differences,
  sampleText,
  variant,
}: {
  productId: string;
  productName: string;
  working: { id: string; version: number };
  published: { version: number } | null;
  preview: Preview | null;
  before: Preview | null;
  differences: string[];
  sampleText: string;
  variant: "default" | "outline";
}) {
  return (
    <ConfirmDialog
      tone="default"
      title={`Publicar «${productName}» na loja?`}
      confirmLabel="Publicar na loja"
      formAction={confirmAndPublishAction.bind(null, productId, working.id)}
      trigger={<Button variant={variant}>Publicar na loja</Button>}
    >
      <p>
        Os clientes passam a ver a versão {working.version}. Os orçamentos e as encomendas já feitos
        não mudam.
      </p>
      {preview?.ok && (
        <PriceTicket
          title={`Depois de publicar, no exemplo (${sampleText})`}
          rows={[]}
          totals={{
            netCents: preview.netCents,
            vatRate: preview.vatRate,
            totalCents: preview.totalCents,
          }}
          note={
            before?.ok ? (
              <>
                Agora na loja:{" "}
                <span className="tabular-nums">{formatEuros(before.totalCents)}</span>
                {before.totalCents !== preview.totalCents && (
                  <span className="tabular-nums">
                    {" "}
                    ({preview.totalCents > before.totalCents ? "+" : "−"}
                    {formatEuros(Math.abs(preview.totalCents - before.totalCents))})
                  </span>
                )}
              </>
            ) : published ? (
              "Na versão da loja, este exemplo não se calcula."
            ) : (
              "Ainda não está na loja."
            )
          }
        />
      )}
      {published && (
        <div className="text-ink-soft text-sm">
          {differences.length > 0 ? (
            <ul className="grid list-disc gap-0.5 pl-5">
              {differences.map((difference) => (
                <li key={difference}>{difference}</li>
              ))}
            </ul>
          ) : (
            <p>Sem diferenças nas opções, nas linhas de custo e nas regras.</p>
          )}
        </div>
      )}
    </ConfirmDialog>
  );
}
