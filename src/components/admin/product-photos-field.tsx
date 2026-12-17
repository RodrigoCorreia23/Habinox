"use client";

/**
 * Fotografias de um produto: a galeria da página do produto na loja. A primeira
 * é a principal (o cartão 4:5 da grelha). Acrescentar envia cada ficheiro para
 * POST /admin/imagens; remover, mudar a ordem e o ponto de foco são server actions.
 * As fotografias não têm versões: mudam logo na loja.
 */
import { useRouter } from "next/navigation";
import { type DragEvent, type MouseEvent, useState, useTransition } from "react";
import { cn } from "cn";
import { ArrowLeft, ArrowRight, ImagePlus } from "lucide-react";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { useToast } from "@/components/admin/toaster";
import { Button } from "@/components/ui/button";
import {
  moveProductPhotoAction,
  removeProductPhotoAction,
  setProductPhotoFocusAction,
} from "@/app/admin/produtos/photo-actions";
import {
  ACCEPTED_IMAGE_TYPES,
  checkImageSize,
  type Focus,
  IMAGE_SLOTS,
  MAX_IMAGE_BYTES,
  objectPosition,
} from "@/lib/images";
import { MAX_PRODUCT_PHOTOS, photoLimitProblem } from "@/lib/product-photos";
import { attachUpload } from "@/components/admin/upload";

export interface PhotoItem {
  id: string;
  url: string;
  focus: Focus | null;
}

/** Verifica no browser o formato, o peso e as medidas, antes de enviar. */
function checkFile(file: File): Promise<string | null> {
  if (!(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type))
    return Promise.resolve("formato não aceite (use JPEG, PNG ou WebP)");
  if (file.size > MAX_IMAGE_BYTES) return Promise.resolve("tem mais de 10 MB");
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const image = new window.Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(checkImageSize("product", image.naturalWidth, image.naturalHeight));
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      resolve("não é uma imagem válida");
    };
    image.src = url;
  });
}

export function ProductPhotosField({
  productId,
  photos,
}: {
  productId: string;
  photos: PhotoItem[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [uploading, setUploading] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const [busy, startTransition] = useTransition();
  const { minWidth, minHeight } = IMAGE_SLOTS.product;
  const full = photos.length >= MAX_PRODUCT_PHOTOS;

  async function add(files: File[]) {
    if (files.length === 0) return;
    const problems: string[] = [];
    const limit = photoLimitProblem(photos.length, files.length);
    const room = MAX_PRODUCT_PHOTOS - photos.length;
    if (limit) problems.push(limit);
    let added = 0;
    for (const [index, file] of files.slice(0, Math.max(room, 0)).entries()) {
      setUploading(`A enviar ${index + 1} de ${Math.min(files.length, room)}…`);
      const local = await checkFile(file);
      if (local) {
        problems.push(`${file.name}: ${local}`);
        continue;
      }
      const form = new FormData();
      form.set("slot", "product");
      form.set("id", productId);
      form.set("action", "add");
      const attached = await attachUpload(form, file, "image");
      if (!attached.ok) {
        problems.push(`${file.name}: ${attached.message}`);
        continue;
      }
      const response = await fetch("/admin/imagens", { method: "POST", body: form }).catch(
        () => null,
      );
      const result = (await response?.json().catch(() => null)) as {
        ok: boolean;
        message?: string;
      } | null;
      if (result?.ok) added++;
      else problems.push(`${file.name}: ${result?.message ?? "não foi possível enviar"}`);
    }
    setUploading(null);
    setErrors(problems);
    if (added > 0) {
      toast({
        tone: "ok",
        message: added === 1 ? "Fotografia acrescentada." : `${added} fotografias acrescentadas.`,
      });
      router.refresh();
    }
  }

  function run(action: () => Promise<{ ok: boolean; message?: string }>, done?: string) {
    setErrors([]);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        setErrors([result.message ?? "Não foi possível guardar. Tente de novo."]);
        return;
      }
      if (done) toast({ tone: "ok", message: done });
      router.refresh();
    });
  }

  function pickFocus(photo: PhotoItem, event: MouseEvent<HTMLButtonElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const focus = {
      x: Math.round(((event.clientX - box.left) / box.width) * 1000) / 10,
      y: Math.round(((event.clientY - box.top) / box.height) * 1000) / 10,
    };
    run(() => setProductPhotoFocusAction(photo.id, focus), "Foco guardado.");
  }

  function onDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setDragging(false);
    void add([...(event.dataTransfer.files ?? [])]);
  }

  const picker = (
    <input
      type="file"
      multiple
      accept={ACCEPTED_IMAGE_TYPES.join(",")}
      className="sr-only"
      disabled={Boolean(uploading) || full}
      onChange={(event) => {
        void add([...(event.target.files ?? [])]);
        event.target.value = "";
      }}
    />
  );

  return (
    <div
      className="grid gap-4"
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      {photos.length > 0 && (
        <ol
          aria-label="Fotografias, pela ordem da loja"
          className="grid grid-cols-[repeat(auto-fill,7.5rem)] gap-4"
        >
          {photos.map((photo, index) => (
            <li key={photo.id} className="grid min-w-0 content-start gap-2">
              {index === 0 ? (
                <button
                  type="button"
                  onClick={(event) => pickFocus(photo, event)}
                  disabled={busy}
                  aria-label="Fotografia principal: clique no ponto que nunca é cortado no cartão"
                  className="bg-surface-alt focus-visible:ring-amber-ink relative aspect-[4/5] cursor-crosshair overflow-hidden rounded-[2px] outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- miniatura do backoffice */}
                  <img
                    src={photo.url}
                    alt=""
                    className="h-full w-full object-cover"
                    style={{ objectPosition: objectPosition(photo.focus) }}
                  />
                </button>
              ) : (
                <div className="bg-surface-alt aspect-[4/5] overflow-hidden rounded-[2px]">
                  {/* eslint-disable-next-line @next/next/no-img-element -- miniatura do backoffice */}
                  <img src={photo.url} alt="" className="h-full w-full object-cover" />
                </div>
              )}
              <p className="text-steel text-xs">
                {index === 0 ? (
                  <>
                    <span className="text-ink font-medium">Principal</span> · na grelha da loja
                  </>
                ) : (
                  `Fotografia ${index + 1}`
                )}
              </p>
              <div className="flex flex-wrap items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={busy || index === 0}
                  aria-label={`Passar a fotografia ${index + 1} para antes`}
                  onClick={() => run(() => moveProductPhotoAction(photo.id, "up"))}
                >
                  <ArrowLeft aria-hidden className="size-4" strokeWidth={1.5} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={busy || index === photos.length - 1}
                  aria-label={`Passar a fotografia ${index + 1} para depois`}
                  onClick={() => run(() => moveProductPhotoAction(photo.id, "down"))}
                >
                  <ArrowRight aria-hidden className="size-4" strokeWidth={1.5} />
                </Button>
                {index > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    className="h-auto min-h-9 px-2 text-left whitespace-normal"
                    onClick={() =>
                      run(
                        () => moveProductPhotoAction(photo.id, "first"),
                        "Passou a fotografia principal.",
                      )
                    }
                  >
                    Passar a principal
                  </Button>
                )}
                <ConfirmButton
                  type="button"
                  size="sm"
                  label="Remover"
                  ariaLabel={`Remover a fotografia ${index + 1}`}
                  question="Remover esta fotografia?"
                  consequence={
                    index === 0 && photos.length > 1
                      ? "A seguinte passa a ser a principal."
                      : index === 0
                        ? "O produto fica sem fotografia na loja."
                        : "Deixa de aparecer na loja."
                  }
                  confirmLabel="Remover"
                  pending={busy}
                  onConfirm={() =>
                    run(() => removeProductPhotoAction(photo.id), "Fotografia removida.")
                  }
                />
              </div>
            </li>
          ))}
        </ol>
      )}

      {photos.length > 0 && (
        <p className="text-steel text-[13px]">
          Na principal, clique no ponto que nunca é cortado no cartão da grelha. Na página do
          produto as fotografias aparecem inteiras, pela ordem acima.
        </p>
      )}

      {full ? (
        <p className="text-steel text-[13px]">
          Chegou ao máximo de {MAX_PRODUCT_PHOTOS} fotografias. Remova uma para acrescentar outra.
        </p>
      ) : (
        <label
          className={cn(
            "border-line-strong hover:bg-surface-alt/50 has-[input:focus-visible]:ring-amber-ink flex cursor-pointer flex-col items-start gap-2 rounded-[2px] border border-dashed bg-white p-6 text-sm transition-colors duration-150 has-[input:focus-visible]:ring-2",
            dragging && "border-amber-ink bg-amber-wash",
            uploading && "cursor-progress opacity-70",
          )}
        >
          <ImagePlus aria-hidden className="text-steel size-5" strokeWidth={1.5} />
          <span className="text-ink">
            {uploading ?? (
              <>
                Arraste fotografias ou{" "}
                <span className="text-amber-ink underline underline-offset-4">
                  Acrescentar fotografias
                </span>
              </>
            )}
          </span>
          <span className="text-steel text-[13px]">
            Mínimo {minWidth} × {minHeight} px · JPEG, PNG ou WebP até 10 MB · até{" "}
            {MAX_PRODUCT_PHOTOS} fotografias
          </span>
          {picker}
        </label>
      )}

      {errors.length > 0 && (
        <ul role="alert" className="text-danger grid gap-1 text-[13px]">
          {errors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
