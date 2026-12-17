/**
 * Página de produto da loja: caminho, nome, descrição e configurador. Partilhada
 * pela página pública e pela pré-visualização da equipa, para não divergirem.
 */
import { getTranslations } from "next-intl/server";
import { Configurator, type QuoteFetcher } from "@/components/shop/configurator";
import { Link } from "@/i18n/navigation";
import type { ConfiguratorData } from "@/server/store/catalog";

export async function ProductView({
  locale,
  product,
  category,
  configurator,
  validityDays,
  quote,
  canAddToCart,
  refreshKey,
  children,
}: {
  locale: string;
  product: {
    id: string;
    name: string;
    description: string | null;
    modelUrl: string | null;
    modelPaint: number[] | null;
    photos: string[];
  };
  category: { slug: string; name: string };
  configurator: ConfiguratorData;
  validityDays: number;
  quote?: QuoteFetcher;
  canAddToCart?: boolean;
  refreshKey?: string | number;
  /** Antes do caminho (ex.: a faixa da pré-visualização). */
  children?: React.ReactNode;
}) {
  const t = await getTranslations("Shop");
  return (
    <main className="mx-auto w-full max-w-[1440px] px-5 pt-10 pb-24 md:px-14 md:pt-14 md:pb-36">
      {children}
      <nav
        aria-label={t("category.breadcrumb")}
        className="vt-product-enter text-night-faint font-mono text-xs"
      >
        <Link href="/#familias" className="hover:text-amber">
          {t("catalog.title")}
        </Link>
        {" / "}
        <Link href={`/loja/${category.slug}`} className="hover:text-amber">
          {category.name}
        </Link>
      </nav>
      <h1 className="vt-product-enter font-display mt-6 text-[clamp(56px,7vw,80px)] leading-none">
        {product.name}
      </h1>
      {product.description && (
        <p className="vt-product-enter text-night-muted mt-6 max-w-2xl text-base leading-relaxed md:text-lg">
          {product.description}
        </p>
      )}
      <div className="mt-12 md:mt-16">
        <Configurator
          productId={product.id}
          locale={locale}
          data={configurator}
          modelUrl={product.modelUrl}
          modelPaint={product.modelPaint}
          photos={product.photos}
          productName={product.name}
          validityDays={validityDays}
          quote={quote}
          canAddToCart={canAddToCart}
          refreshKey={refreshKey}
        />
      </div>
    </main>
  );
}
