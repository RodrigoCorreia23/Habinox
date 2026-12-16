import type { Metadata } from "next";
import { routing } from "@/i18n/routing";
import { pageAlternates } from "@/lib/seo";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LegalPage } from "@/components/shop/legal-page";
import { getLegalDocument } from "@/content/legal";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/cookies">): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: `${getLegalDocument("cookies", locale).title} · Habinox`,
    alternates: pageAlternates(locale, "/cookies", routing.locales),
  };
}

export default async function Page({ params }: PageProps<"/[locale]/cookies">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Shop.legal");
  const document = getLegalDocument("cookies", locale);
  return (
    <LegalPage
      document={document}
      updatedLabel={t("updated", { date: document.updated })}
      portugueseOnly={locale !== "pt" ? t("portugueseOnly") : undefined}
    />
  );
}
