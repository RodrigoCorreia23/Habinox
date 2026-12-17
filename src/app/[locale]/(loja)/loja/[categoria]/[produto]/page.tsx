import type { Metadata } from "next";
import { intlLocale } from "@/i18n/locales";
import { routing } from "@/i18n/routing";
import { jsonLdScript, openGraphBase, pageAlternates, productLd } from "@/lib/seo";
import { COMPANY } from "@/content/legal/company";
import { siteUrl } from "@/server/seo";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { ProductView } from "@/components/shop/product-view";
import { getStoreProduct } from "@/server/store/catalog";
import { getSetting } from "@/server/settings";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/loja/[categoria]/[produto]">): Promise<Metadata> {
  const { locale, categoria, produto } = await params;
  const data = await getStoreProduct(categoria, produto, locale);
  return data
    ? {
        title: `${data.product.name} · Habinox`,
        description: data.product.description ?? undefined,
        alternates: pageAlternates(locale, `/loja/${categoria}/${produto}`, routing.locales),
        openGraph: {
          ...openGraphBase(intlLocale(locale)),
          title: `${data.product.name} · Habinox`,
          description: data.product.description ?? undefined,
          url: `/${locale}/loja/${categoria}/${produto}`,
          ...(data.product.photos.length > 0 && { images: data.product.photos }),
        },
      }
    : {};
}

export default async function ProductPage({
  params,
}: PageProps<"/[locale]/loja/[categoria]/[produto]">) {
  const { locale, categoria, produto } = await params;
  setRequestLocale(locale);
  const data = await getStoreProduct(categoria, produto, locale);
  if (!data) notFound();
  const { days } = await getSetting("quote_validity_days");

  const url = new URL(`/${locale}/loja/${categoria}/${produto}`, siteUrl()).toString();
  const jsonLd = productLd({
    name: data.product.name,
    description: data.product.description,
    url,
    images: data.product.photos.map((photo) => new URL(photo, siteUrl()).toString()),
    category: data.category.name,
    brand: COMPANY.brand,
    fromCents: data.fromCents,
  });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }}
      />
      <ProductView
        locale={locale}
        product={data.product}
        category={data.category}
        configurator={data.configurator}
        validityDays={days}
      />
    </>
  );
}
