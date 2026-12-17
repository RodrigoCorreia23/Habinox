"use client";

/**
 * Cartão de produto na página da categoria. Ao carregar, a fotografia levanta-se logo
 * do cartão e fica a flutuar (com um desfoque suave, se a página demorar) enquanto a
 * página do produto chega; depois viaja até à fotografia grande (ViewTransition do
 * React, "product-open"). A fotografia que flutua é uma cópia presa ao ecrã, e é ela
 * que leva o nome da passagem; sem ela (movimento reduzido), leva-o o cartão.
 */
import Image, { getImageProps } from "next/image";
import {
  type MouseEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  ViewTransition,
} from "react";
import { createPortal } from "react-dom";
import { Link } from "@/i18n/navigation";
import { type Focus, objectPosition } from "@/lib/images";
import {
  clearProductOpening,
  GALLERY_PHOTO_SIZES,
  PRODUCT_PHOTO_TRANSITION,
  startProductOpening,
} from "./product-transition";

const SIZES = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw";
/** Se a página não chegar neste tempo (erro, sem rede), a fotografia volta ao cartão. */
const GIVE_UP_MS = 20_000;

type Box = { top: number; left: number; width: number; height: number; zoomed: boolean };

export function ProductCard({
  href,
  name,
  description,
  imageUrl,
  imageFocus,
  configureLabel,
  fromLabel = null,
}: {
  href: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  imageFocus: Focus | null;
  configureLabel: string;
  /** «desde 1 290,00 €» (null = sem preço). */
  fromLabel?: string | null;
}) {
  const [opening, setOpening] = useState(false);
  const [lift, setLift] = useState<Box | null>(null);
  // A fotografia do cartão só se esconde quando a cópia já está pronta a mostrar.
  const [ready, setReady] = useState(false);
  const photo = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLImageElement>(null);

  useLayoutEffect(() => {
    if (!lift) return;
    const image = copy.current;
    if (!image) return;
    let live = true;
    image
      .decode()
      .catch(() => undefined)
      .then(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, [lift]);

  useEffect(() => {
    if (!opening) return;
    const giveUp = window.setTimeout(() => {
      setOpening(false);
      setLift(null);
      setReady(false);
      clearProductOpening();
    }, GIVE_UP_MS);
    return () => {
      window.clearTimeout(giveUp);
      clearProductOpening();
    };
  }, [opening]);

  // A fotografia grande da página do produto descarrega-se logo que o cartão é apontado
  // (rato, dedo ou teclado): o mesmo ficheiro que a galeria vai pedir. Sem isto, na
  // primeira visita, a passagem esperava por ela ou começava sem ela.
  const warmed = useRef(false);
  const warm = () => {
    if (warmed.current || !imageUrl) return;
    warmed.current = true;
    const { props } = getImageProps({
      src: imageUrl,
      alt: "",
      fill: true,
      sizes: GALLERY_PHOTO_SIZES,
    });
    const image = document.createElement("img");
    if (props.sizes) image.sizes = props.sizes;
    if (props.srcSet) image.srcset = props.srcSet;
    image.src = props.src;
    image.decode().catch(() => undefined);
  };

  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    warm();
    // Abrir noutro separador ou janela: sem animação.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    setOpening(true);
    startProductOpening();
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rect = photo.current?.getBoundingClientRect();
    if (imageUrl && rect && !reduced) {
      // Com o rato em cima, o cartão mostra a fotografia aproximada: a cópia começa igual.
      const zoomed = photo.current?.matches(":hover") ?? false;
      setLift({ top: rect.top, left: rect.left, width: rect.width, height: rect.height, zoomed });
    }
  };

  const style = { objectPosition: objectPosition(imageFocus) };
  return (
    <Link
      href={href}
      className="group block"
      transitionTypes={["product-open"]}
      onClick={onClick}
      onPointerEnter={warm}
      onTouchStart={warm}
      onFocus={warm}
    >
      {/* Sem imagem, fica o fundo de uma imagem a carregar (DESIGN.md › surface). */}
      <div className="bg-night-surface relative flex aspect-[4/5] items-end overflow-hidden p-6">
        {imageUrl && (
          <ViewTransition
            name={opening && !lift ? PRODUCT_PHOTO_TRANSITION : undefined}
            share="product-morph"
            default="none"
          >
            <div
              ref={photo}
              className={lift && ready ? "absolute inset-0 opacity-0" : "absolute inset-0"}
            >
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
      {fromLabel && <p className="text-night-soft mt-3 font-mono text-sm">{fromLabel}</p>}
      {opening &&
        createPortal(
          <>
            {/* Véu por cima da página: mais leve do que baixar a opacidade de tudo. */}
            <div aria-hidden className="product-veil pointer-events-none fixed inset-0 z-40" />
            {lift && imageUrl && (
              <ViewTransition name={PRODUCT_PHOTO_TRANSITION} share="product-morph" default="none">
                <div
                  aria-hidden
                  className="product-lift pointer-events-none fixed z-50"
                  style={{ top: lift.top, left: lift.left, width: lift.width, height: lift.height }}
                >
                  <div className="product-lift-photo absolute inset-0 overflow-hidden">
                    <Image
                      ref={copy}
                      src={imageUrl}
                      alt=""
                      fill
                      loading="eager"
                      sizes={SIZES}
                      className={lift.zoomed ? "product-unzoom object-cover" : "object-cover"}
                      style={style}
                    />
                  </div>
                </div>
              </ViewTransition>
            )}
          </>,
          document.body,
        )}
    </Link>
  );
}
