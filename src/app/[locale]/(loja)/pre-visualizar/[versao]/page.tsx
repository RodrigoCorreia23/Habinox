import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { z } from "zod";
import { ProductView } from "@/components/shop/product-view";
import { requireAdmin } from "@/server/auth/session";
import { getSetting } from "@/server/settings";
import { getPreviewProduct, type MissingPrice } from "@/server/store/catalog";
import { previewQuoteAction } from "../actions";
import { RefreshOnFocus } from "./refresh-on-focus";

// «Ver como o cliente»: a página real do produto com uma versão qualquer
// (rascunho incluído), só para a equipa. Sempre ao vivo, nunca em cache.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pré-visualização · Habinox",
  robots: { index: false, follow: false },
};

const STATUS_LABEL = { draft: "rascunho", published: "publicada", old: "anterior" } as const;

const NO_PRICE: Record<Exclude<MissingPrice, null>, string> = {
  "no-lines": "Ainda sem preço: faltam materiais ou mão de obra",
  margins: "Ainda sem preço: há margens por decidir",
};

export default async function PreviewPage({
  params,
}: PageProps<"/[locale]/pre-visualizar/[versao]">) {
  const { locale, versao } = await params;
  setRequestLocale(locale);
  // Primeiro o papel (sem sessão → login e regresso aqui; sem ser admin → 404), depois o id.
  await requireAdmin(`/${locale}/pre-visualizar/${encodeURIComponent(versao)}`, locale);
  if (!z.uuid().safeParse(versao).success) notFound();
  const data = await getPreviewProduct(versao, locale);
  if (!data) notFound();
  const { days } = await getSetting("quote_validity_days");

  // Textos da faixa em PT, como o backoffice: só a equipa os vê.
  return (
    <ProductView
      locale={locale}
      product={data.product}
      category={data.category}
      configurator={data.configurator}
      validityDays={days}
      quote={previewQuoteAction.bind(null, data.version.id, locale)}
      canAddToCart={false}
      refreshKey={data.loadedAt}
    >
      <RefreshOnFocus />
      <div
        role="note"
        className="border-amber-border bg-night-surface mb-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border px-5 py-4"
      >
        <div className="grid gap-1">
          <p className="text-amber font-mono text-xs tracking-[0.08em] uppercase">
            Pré-visualização · versão {data.version.number} ({STATUS_LABEL[data.version.status]}) ·
            só a equipa vê
          </p>
          {data.missingPrice && (
            <p className="text-night-soft text-sm">{NO_PRICE[data.missingPrice]}</p>
          )}
        </div>
        {/* /admin fica fora das rotas com língua: ligação simples, sem o Link do next-intl. */}
        <a
          href={`/admin/produtos/${data.product.id}`}
          className="text-night-text hover:text-amber focus-visible:outline-night-text flex min-h-11 items-center text-sm underline underline-offset-4 outline-offset-3 focus-visible:outline-2"
        >
          Voltar ao backoffice
        </a>
      </div>
    </ProductView>
  );
}
