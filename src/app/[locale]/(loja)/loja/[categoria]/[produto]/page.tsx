import type { Metadata } from "next";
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

  return (
    <ProductView
      locale={locale}
      product={data.product}
      category={data.category}
      configurator={data.configurator}
      validityDays={days}
    />
  );
}
