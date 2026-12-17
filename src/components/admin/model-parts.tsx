"use client";

/**
 * Peças do modelo 3D (passo 1 do produto): o que o ficheiro do TopSolid tem, quantas
 * e quanto medem, no tamanho em que foi desenhado. Lista de partida para escrever os
 * materiais no passo 2; não mexe em preços. A coluna «Leva a cor» diz que peças
 * pintam com a cor escolhida pelo cliente no 3D (por omissão, perfis e chapas).
 */
import { useState } from "react";
import { setModelPartPaintAction } from "@/app/admin/produtos/model-actions";
import { DataTable } from "@/components/admin/data-table";
import { Measure, Missing } from "@/components/admin/format";
import { useToast } from "@/components/admin/toaster";
import {
  type ModelPart,
  type ModelParts,
  type PaintChoices,
  partKey,
  partPainted,
} from "@/lib/glb-parts";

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

function PaintBox({
  part,
  checked,
  busy,
  onChange,
}: {
  part: ModelPart;
  checked: boolean;
  busy: boolean;
  onChange: (painted: boolean) => void;
}) {
  return (
    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        aria-busy={busy}
        onChange={(event) => !busy && onChange(event.target.checked)}
        className="size-4"
        aria-label={`${part.name} (${KIND[part.kind].toLowerCase()}) leva a cor`}
      />
      <span className="md:hidden">Leva a cor</span>
    </label>
  );
}

export function ModelPartsTable({
  productId,
  model,
  choices,
  onChoices,
}: {
  productId: string;
  model: ModelParts;
  choices: PaintChoices | null;
  onChoices: (choices: PaintChoices) => void;
}) {
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const { width, height } = model.size;

  async function change(part: ModelPart, painted: boolean) {
    const key = partKey(part);
    const before = choices;
    // Muda logo; volta atrás se não se gravar.
    onChoices({ ...choices, [key]: painted });
    setBusy(key);
    const result = await setModelPartPaintAction(productId, key, painted).catch(() => null);
    setBusy(null);
    if (!result?.ok) {
      onChoices(before ?? {});
      return toast({
        tone: "danger",
        message: result?.message ?? "Não foi possível guardar. Tente de novo.",
      });
    }
    onChoices(result.choices);
  }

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
        <p className="text-steel text-[13px]">
          {model.finishMaterial
            ? "No 3D, a cor que o cliente escolhe vai para as peças com o material «acabamento» e para as que marcar em «Leva a cor»."
            : "No 3D, a cor que o cliente escolhe vai para as peças marcadas em «Leva a cor» (de início, os perfis e as chapas). Tire o visto às que não são pintadas, como as de inox. Muda logo na loja."}
        </p>
      </div>
      <DataTable
        caption="Peças do modelo 3D"
        rows={model.parts}
        rowKey={partKey}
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
          {
            key: "paint",
            header: "Leva a cor",
            mobile: "meta",
            cell: (part) => (
              <PaintBox
                part={part}
                checked={partPainted(part, model, choices)}
                busy={busy === partKey(part)}
                onChange={(painted) => void change(part, painted)}
              />
            ),
          },
        ]}
      />
    </section>
  );
}
