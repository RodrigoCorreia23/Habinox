"use client";

/**
 * Cartão de produto na página da categoria. Ao carregar, a fotografia levanta-se logo
 * do cartão e fica a flutuar (com um desfoque suave, se a página demorar) enquanto a
 * página do produto chega; depois viaja até à fotografia grande (ViewTransition do
 * React, "product-open"). A fotografia que flutua é uma cópia presa ao ecrã, e é ela
 * que leva o nome da passagem; sem ela (movimento reduzido), leva-o o cartão.
 */
import Image from "next/image";
import { type MouseEvent, useEffect, useRef, useState, ViewTransition } from "react";
import { createPortal } from "react-dom";
import { Link } from "@/i18n/navigation";
import { type Focus, objectPosition } from "@/lib/images";
import {
  clearProductOpening,
  PRODUCT_PHOTO_TRANSITION,
  startProductOpening,
} from "./product-transition";

const SIZES = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw";
/** Se a página não chegar neste tempo (erro, sem rede), a fotografia volta ao cartão. */
const GIVE_UP_MS = 20_000;

type Box = { top: number; left: number; width: number; height: number };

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
  const [lift, setLift] = useState<Box | null>(null);
  const photo = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!opening) return;
    const giveUp = window.setTimeout(() => {
      setOpening(false);
      setLift(null);
      clearProductOpening();
    }, GIVE_UP_MS);
    return () => {
      window.clearTimeout(giveUp);
      clearProductOpening();
    };
  }, [opening]);

  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    // Abrir noutro separador ou janela: sem animação.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    setOpening(true);
    startProductOpening();
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rect = photo.current?.getBoundingClientRect();
    if (imageUrl && rect && !reduced) {
      setLift({ top: rect.top, left: rect.left, width: rect.width, height: rect.height });
    }
  };

  const style = { objectPosition: objectPosition(imageFocus) };
  return (
    <Link href={href} className="group block" transitionTypes={["product-open"]} onClick={onClick}>
      {/* Sem imagem, fica o fundo de uma imagem a carregar (DESIGN.md › surface). */}
      <div className="bg-night-surface relative flex aspect-[4/5] items-end overflow-hidden p-6">
        {imageUrl && (
          <ViewTransition
            name={opening && !lift ? PRODUCT_PHOTO_TRANSITION : undefined}
            share="product-morph"
            default="none"
          >
            <div ref={photo} className={lift ? "absolute inset-0 opacity-0" : "absolute inset-0"}>
              <Image
                src={imageUrl}
                alt=""
                fill
                sizes={SIZES}
                className="object-cover transition-transform duration-[1.1s] ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-[1.04]"
                style={style}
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
      {lift &&
        imageUrl &&
        createPortal(
          <ViewTransition name={PRODUCT_PHOTO_TRANSITION} share="product-morph" default="none">
            <div aria-hidden className="product-lift pointer-events-none fixed z-50" style={lift}>
              <Image
                src={imageUrl}
                alt=""
                fill
                sizes={SIZES}
                className="object-cover"
                style={style}
              />
            </div>
          </ViewTransition>,
          document.body,
        )}
    </Link>
  );
}
