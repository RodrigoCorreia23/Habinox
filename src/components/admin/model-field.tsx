"use client";

/**
 * Modelo 3D do produto (GLB exportado do TopSolid): enviar, trocar e remover.
 * Envia para /admin/modelos (rota, não server action, por causa do tamanho).
 * Os nomes das peças em falta aparecem como avisos: o ficheiro fica guardado. Por
 * baixo, a lista de peças lida do ficheiro (ModelPartsTable).
 */
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { Box } from "lucide-react";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { ModelPartsTable } from "@/components/admin/model-parts";
import { Notice } from "@/components/admin/notice";
import { attachUpload } from "@/components/admin/upload";
import { useToast } from "@/components/admin/toaster";
import { Button } from "@/components/ui/button";
import type { ModelInfo, PaintChoices } from "@/lib/glb-parts";

type Result =
  { ok: true; url: string | null; info: ModelInfo | null } | { ok: false; message: string };

export function ModelField({
  productId,
  initialUrl,
  initialInfo,
  initialPaint,
}: {
  productId: string;
  initialUrl: string | null;
  /** Avisos e peças do modelo guardado (null = sem modelo). */
  initialInfo: ModelInfo | null;
  /** Coluna «Leva a cor»: o que o Bruno mudou face à regra. */
  initialPaint: PaintChoices | null;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<ModelInfo | null>(initialInfo);
  // Um modelo novo começa sem escolhas (o servidor limpa-as).
  const [paint, setPaint] = useState<PaintChoices | null>(initialPaint);
  const warnings = info?.warnings ?? [];

  async function send(action: "save" | "remove", file?: File) {
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.set("id", productId);
    form.set("action", action);
    if (file) {
      const attached = await attachUpload(form, file, "model");
      if (!attached.ok) {
        setBusy(false);
        if (input.current) input.current.value = "";
        return setError(attached.message);
      }
    }
    const response = await fetch("/admin/modelos", { method: "POST", body: form }).catch(
      () => null,
    );
    const result = (await response?.json().catch(() => null)) as Result | null;
    setBusy(false);
    if (input.current) input.current.value = "";
    if (!result) return setError("Não foi possível enviar. Verifique a ligação e tente de novo.");
    if (!result.ok) return setError(result.message);
    setInfo(result.info);
    setPaint(null);
    toast({
      tone: "ok",
      message: action === "remove" ? "Modelo 3D removido." : "Modelo 3D guardado.",
    });
    router.refresh();
  }

  return (
    <div className="grid gap-3">
      {initialUrl ? (
        <p className="text-ink-soft flex items-center gap-2 text-sm">
          <Box className="text-steel size-4" strokeWidth={1.5} aria-hidden />
          Este produto tem modelo 3D: na loja aparece o botão «3D» ao lado do desenho.
        </p>
      ) : (
        <p className="text-steel text-sm">
          Sem modelo 3D, a loja mostra só o desenho cotado. Envie o ficheiro GLB exportado do
          TopSolid: peças separadas, as que levam a cor no material «acabamento».
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={input}
          id={inputId}
          type="file"
          accept=".glb,model/gltf-binary"
          className="sr-only"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void send("save", file);
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          {busy ? "A enviar…" : initialUrl ? "Trocar modelo 3D" : "Enviar modelo 3D"}
        </Button>
        {initialUrl && (
          <ConfirmButton
            type="button"
            label="Remover modelo 3D"
            question="Remover o modelo 3D?"
            consequence="A loja deixa de mostrar a vista 3D deste produto."
            confirmLabel="Remover"
            pending={busy}
            onConfirm={() => void send("remove")}
          />
        )}
      </div>
      <p className="text-steel-light text-[12px]">Ficheiro .glb até 40 MB.</p>

      {error && (
        <p role="alert" className="text-danger text-[13px]">
          {error}
        </p>
      )}
      {initialUrl && warnings.length > 0 && (
        <Notice tone="warn" title="Convém ver o ficheiro">
          <ul className="grid gap-0.5">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </Notice>
      )}
      {initialUrl && info?.parts && (
        <ModelPartsTable
          productId={productId}
          model={info.parts}
          choices={paint}
          onChoices={setPaint}
        />
      )}
    </div>
  );
}
