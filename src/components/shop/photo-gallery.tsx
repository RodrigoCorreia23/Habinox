"use client";

/**
 * Fotografias do produto na loja: a fotografia inteira no palco (sem recorte,
 * seja ao alto ou ao baixo) e as miniaturas por baixo, que se escolhem com o
 * rato, o dedo ou as setas do teclado.
 */
import Image from "next/image";
import { type KeyboardEvent, useLayoutEffect, useRef, useState, ViewTransition } from "react";
import { useTranslations } from "next-intl";
import {
  clearProductOpening,
  GALLERY_PHOTO_SIZES,
  PRODUCT_PHOTO_TRANSITION,
} from "./product-transition";

export function PhotoGallery({ photos, name }: { photos: string[]; name: string }) {
  // Chegou pela categoria: a página já não fica escurecida na imagem final da passagem.
  useLayoutEffect(() => clearProductOpening(), []);
  const t = useTranslations("Shop.configurator");
  const [current, setCurrent] = useState(0);
  const thumbs = useRef<(HTMLButtonElement | null)[]>([]);
  const index = Math.min(current, photos.length - 1);
  const src = photos[index];
  if (!src) return null;

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    const step =
      event.key === "ArrowRight"
        ? 1
        : event.key === "ArrowLeft"
          ? -1
          : event.key === "Home"
            ? -index
            : event.key === "End"
              ? photos.length - 1 - index
              : 0;
    if (step === 0) return;
    event.preventDefault();
    const next = (index + step + photos.length) % photos.length;
    setCurrent(next);
    thumbs.current[next]?.focus();
  }

  return (
    <div className="grid gap-3">
      {/* A fotografia do cartão da categoria viaja até aqui (product-card.tsx). */}
      <ViewTransition name={PRODUCT_PHOTO_TRANSITION} share="product-morph" default="none">
        <figure className="bg-night-stage relative aspect-[4/3] w-full overflow-hidden">
          <Image
            key={src}
            src={src}
            alt={t("photoAlt", { name, n: index + 1 })}
            fill
            priority={index === 0}
            sizes={GALLERY_PHOTO_SIZES}
            className="object-contain"
          />
        </figure>
      </ViewTransition>
      {photos.length > 1 && (
        <div
          role="group"
          aria-label={t("photoPicker")}
          onKeyDown={onKey}
          className="flex gap-2 overflow-x-auto pb-1"
        >
          {photos.map((photo, position) => (
            <button
              key={photo}
              ref={(element) => {
                thumbs.current[position] = element;
              }}
              type="button"
              aria-pressed={position === index}
              aria-label={t("photoThumb", { n: position + 1, total: photos.length })}
              tabIndex={position === index ? 0 : -1}
              onClick={() => setCurrent(position)}
              className={`bg-night-surface relative aspect-[4/3] w-20 shrink-0 overflow-hidden border transition-opacity md:w-24 ${
                position === index
                  ? "border-amber"
                  : "border-transparent opacity-60 hover:opacity-100"
              }`}
            >
              <Image src={photo} alt="" fill sizes="96px" className="object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
