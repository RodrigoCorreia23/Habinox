import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { type Column, DataTable } from "@/components/admin/data-table";
import { Notice } from "@/components/admin/notice";
import { PageBody } from "@/components/admin/page-body";
import { PageHeader } from "@/components/admin/page-header";
import { Panel, Section } from "@/components/admin/section";
import { MATERIAL_STATUS } from "@/components/admin/status";
import { StatusBadge } from "@/components/admin/status-badge";
import {
  type CostHistoryEntry,
  costHistory,
  formatChange,
  overallChange,
  withCurrentCost,
} from "@/lib/cost-history";
import { formatDateTime } from "@/lib/format-date";
import { fractionToPercent } from "@/lib/percent";
import { requireAdmin } from "@/server/auth/session";
import { getMaterial, listCostHistory, listMaterialUsage } from "@/server/catalog/materials";
import { MarginField } from "../forms";
import { formatUnitCost } from "../margin-price";

export const metadata: Metadata = { title: "Material · Habinox" };

/** Linhas do histórico mostradas (a consulta traz até 200). */
const HISTORY_LIMIT = 200;

export default async function MaterialPage({ params }: PageProps<"/admin/materiais/[id]">) {
  const { id } = await params;
  await requireAdmin(`/admin/materiais/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  const [material, observations, usage] = await Promise.all([
    getMaterial(id),
    listCostHistory(id, HISTORY_LIMIT),
    listMaterialUsage(),
  ]);
  if (!material) notFound();
  const products = usage.get(id) ?? [];
  const allCosts = withCurrentCost(observations, {
    cost: material.cost,
    observedAt: material.costUpdatedAt,
  });
  const history = costHistory(allCosts);
  const overall = formatChange(overallChange(allCosts));
  const percent = material.margin === null ? "" : fractionToPercent(material.margin);

  const columns: Column<CostHistoryEntry>[] = [
    {
      key: "data",
      header: "Data",
      primary: true,
      cell: (entry) => formatDateTime(entry.observedAt),
    },
    {
      key: "custo",
      header: "Custo do ERP",
      align: "right",
      className: "tabular-nums whitespace-nowrap",
      cell: (entry) => (
        <>
          {formatUnitCost(entry.cost)} <span className="text-steel">/ {material.unit}</span>
        </>
      ),
    },
    {
      key: "variacao",
      header: "Variação",
      align: "right",
      className: "tabular-nums whitespace-nowrap",
      cell: (entry) => {
        const change = formatChange(entry.changePercent);
        if (!change)
          return (
            <span className="text-steel">
              {entry.changePercent === null ? "Primeiro registo" : "Igual"}
            </span>
          );
        return (
          <span className={entry.changePercent! > 0 ? "text-danger" : "text-ok"}>
            {change}
            <span className="sr-only">{entry.changePercent! > 0 ? " (subiu)" : " (desceu)"}</span>
          </span>
        );
      },
    },
  ];

  return (
    <PageBody>
      <PageHeader
        crumbs={[{ href: "/admin/materiais", label: "Materiais e custos" }]}
        title={material.name}
        status={
          <>
            {material.margin === null && (
              <StatusBadge tone={MATERIAL_STATUS["sem-margem"].tone}>
                {MATERIAL_STATUS["sem-margem"].label}
              </StatusBadge>
            )}
            {material.erpMissingAt && (
              <StatusBadge tone={MATERIAL_STATUS.desaparecido.tone}>
                {MATERIAL_STATUS.desaparecido.label}
              </StatusBadge>
            )}
          </>
        }
        description={
          <>
            Referência no ERP <span className="font-mono">{material.erpCode}</span>
            {material.erpFamily && <> · família {material.erpFamily}</>}
            {material.weightPerUnit && (
              <>
                {" "}
                · {Number(material.weightPerUnit).toLocaleString("pt-PT")} kg por {material.unit}
              </>
            )}
          </>
        }
      />

      <div className="grid gap-12">
        {material.erpMissingAt && (
          <Notice tone="warn" title="Este artigo deixou de existir no ERP">
            Desde {formatDateTime(material.erpMissingAt)}. Os produtos continuam a usar o último
            custo conhecido; confirme no ERP se foi renomeado ou substituído.
          </Notice>
        )}

        <Section title="Custo e margem" panel>
          <div className="grid gap-6">
            <div>
              <p className="text-ink mb-1.5 text-sm font-medium">Custo do ERP</p>
              <p className="tabular-nums">
                <span className="text-[24px] leading-none">{formatUnitCost(material.cost)}</span>{" "}
                <span className="text-steel">/ {material.unit}</span>
              </p>
              <p className="text-steel-light mt-1 text-[12px]">
                Atualizado a {formatDateTime(material.costUpdatedAt)}
                {overall && history.length > 1 && (
                  <>
                    {" "}
                    · {overall} desde {formatDateTime(history.at(-1)!.observedAt)}
                  </>
                )}
              </p>
            </div>
            <MarginField
              id={material.id}
              name={material.name}
              unit={material.unit}
              cost={material.cost}
              percent={percent}
            />
          </div>
        </Section>

        <Section title="Usado em" count={products.length}>
          <Panel>
            {products.length === 0 ? (
              <p className="text-steel text-sm">Nenhum produto usa este material.</p>
            ) : (
              <ul className="grid gap-1 text-sm">
                {products.map((product) => (
                  <li key={product.id}>
                    <Link href={`/admin/produtos/${product.id}`} className="link-admin">
                      {product.name}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </Section>

        <Section
          title="Histórico de custos"
          count={history.length}
          description="Cada vez que a sincronização encontra um custo diferente no ERP, fica aqui. Os orçamentos e as encomendas guardam o custo que usaram."
        >
          <DataTable
            caption={`Histórico de custos de ${material.name}`}
            columns={columns}
            rows={history}
            rowKey={(entry) => entry.observedAt.toISOString()}
            empty={<p className="text-steel text-sm">Ainda não há custos registados.</p>}
            summary={
              history.length === HISTORY_LIMIT ? (
                <>A mostrar os {HISTORY_LIMIT} mais recentes.</>
              ) : undefined
            }
          />
        </Section>
      </div>
    </PageBody>
  );
}
