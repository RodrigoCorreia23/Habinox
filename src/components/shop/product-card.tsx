"use client";

/**
 * Cartão de produto na página da categoria. Ao carregar, a fotografia do cartão
 * viaja até à fotografia grande da página do produto (ViewTransition do React,
 * "product-open"): só o cartão em que se carregou recebe o nome da passagem.
 */
import Image from "next/image";
import { useState, ViewTransition } from "react";
import { Link } from "@/i18n/navigation";
import { type Focus, objectPosition } from "@/lib/images";
import { PRODUCT_PHOTO_TRANSITION } from "./product-transition";

export function ProductCard({
  href,
  name,
  description,
  imageUrl,
  imageFocus,
  configureLabel,
}: {
  href: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  imageFocus: Focus | null;
  configureLabel: string;
}) {
  const [opening, setOpening] = useState(false);
  return (
    <Link
      href={href}
      className="group block"
      transitionTypes={["product-open"]}
      onClick={() => setOpening(true)}
    >
      {/* Sem imagem, fica o fundo de uma imagem a carregar (DESIGN.md › surface). */}
      <div className="bg-night-surface relative flex aspect-[4/5] items-end overflow-hidden p-6">
        {imageUrl && (
          <ViewTransition
            name={opening ? PRODUCT_PHOTO_TRANSITION : undefined}
            share="product-morph"
            default="none"
          >
            <div className="absolute inset-0">
              <Image
                src={imageUrl}
                alt=""
                fill
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                className="object-cover transition-transform duration-[1.1s] ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-[1.04]"
                style={{ objectPosition: objectPosition(imageFocus) }}
              />
            </div>
          </ViewTransition>
        )}
        <span className="bg-amber text-on-amber group-hover:bg-amber-hover relative px-5 py-3 text-sm font-medium">
          {configureLabel}
        </span>
      </div>
      <h2 className="font-display group-hover:text-amber mt-5 text-2xl font-normal transition-colors">
        {name}
      </h2>
      {description && <p className="text-night-muted mt-2 line-clamp-2 text-sm">{description}</p>}
    </Link>
  );
}
