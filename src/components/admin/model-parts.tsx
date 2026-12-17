/**
 * Peças do modelo 3D (passo 1 do produto): o que o ficheiro do TopSolid tem, quantas
 * e quanto medem, no tamanho em que foi desenhado. Lista de partida para escrever os
 * materiais no passo 2; não mexe em preços.
 */
import { DataTable } from "@/components/admin/data-table";
import { Measure, Missing } from "@/components/admin/format";
import type { ModelPart, ModelParts } from "@/lib/glb-parts";

const KIND: Record<ModelPart["kind"], string> = {
  profile: "Perfil",
  sheet: "Chapa",
  piece: "Peça",
  small: "Peça pequena",
};

const m = (value: number) => Math.round(value * 100) / 100;
const mm = (value: number) => Math.round(value * 10000) / 10;

function Each({ part }: { part: ModelPart }) {
  if (part.kind === "profile")
    return part.min === part.max ? (
      <Measure value={m(part.max)} unit="m" />
    ) : (
      <span className="whitespace-nowrap">
        <Measure value={m(part.min)} unit="m" /> a <Measure value={m(part.max)} unit="m" />
      </span>
    );
  if (part.kind === "sheet")
    return part.sheet ? (
      <span className="whitespace-nowrap tabular-nums">
        {m(part.sheet[0]).toLocaleString("pt-PT")} × {m(part.sheet[1]).toLocaleString("pt-PT")}{" "}
        <span className="text-steel">m</span>
      </span>
    ) : (
      <span className="whitespace-nowrap">
        <Measure value={m(part.min)} unit="m²" /> a <Measure value={m(part.max)} unit="m²" />
      </span>
    );
  return <Missing />;
}

export function ModelPartsTable({ model }: { model: ModelParts }) {
  const { width, height } = model.size;
  return (
    <section aria-labelledby="pecas-do-modelo" className="grid gap-3">
      <div className="grid gap-1">
        <h4 id="pecas-do-modelo" className="text-ink text-[15px]/[22px] font-semibold">
          Peças do modelo
        </h4>
        <p className="text-steel text-[13px]">
          Lidas do ficheiro, no tamanho em que foi desenhado: <Measure value={m(width)} unit="m" />{" "}
          de largura × <Measure value={m(height)} unit="m" /> de altura. Servem de lista para
          escrever os materiais no passo 2; os preços vêm do ERP. As peças pequenas (patilhas, abas,
          parafusos) costumam ir nos consumíveis.
        </p>
      </div>
      <DataTable
        caption="Peças do modelo 3D"
        rows={model.parts}
        rowKey={(part) => `${part.kind}|${part.name}`}
        empty={<p className="text-steel text-sm">O ficheiro não tem peças com medidas.</p>}
        columns={[
          {
            key: "name",
            header: "Peça",
            primary: true,
            cell: (part) => (
              <span className="grid">
                <span className="text-ink">{part.name}</span>
                <span className="text-steel-light text-[12px]">
                  {KIND[part.kind]}
                  {part.kind === "sheet" && part.thickness !== undefined && (
                    <>
                      {" · "}
                      <Measure value={mm(part.thickness)} unit="mm" />
                    </>
                  )}
                  {/* No telemóvel a quantidade e o «cada» vêm aqui; à direita fica o total. */}
                  <span className="md:hidden">
                    {" · "}
                    <span className="tabular-nums">{part.count}</span>
                    {part.kind === "profile" || part.kind === "sheet" ? (
                      <>
                        {" × "}
                        <Each part={part} />
                      </>
                    ) : null}
                  </span>
                </span>
              </span>
            ),
          },
          {
            key: "count",
            header: "Quantidade",
            align: "right",
            mobile: "hidden",
            cell: (part) => <span className="tabular-nums">{part.count}</span>,
          },
          {
            key: "each",
            header: "Cada",
            align: "right",
            mobile: "hidden",
            cell: (part) => <Each part={part} />,
          },
          {
            key: "total",
            header: "Total",
            align: "right",
            cell: (part) =>
              part.kind === "profile" ? (
                <Measure value={m(part.total)} unit="m" />
              ) : part.kind === "sheet" ? (
                <Measure value={m(part.total)} unit="m²" />
              ) : (
                <Missing />
              ),
          },
        ]}
      />
    </section>
  );
}
