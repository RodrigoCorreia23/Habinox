/**
 * SEO básico (fase 1): endereços canónicos e alternativos por língua, regras do
 * robots.txt, entradas do sitemap e dados estruturados (JSON-LD). Puro: quem chama
 * passa a URL base, as línguas visíveis e os dados lidos da BD.
 */

/** Páginas legais, públicas e estáveis. */
export const LEGAL_PATHS = ["/termos", "/privacidade", "/cookies"] as const;

export type AppEnv = "development" | "staging" | "production";

/** Caminho de uma página numa língua: "" é a página inicial. */
export function localizedPath(locale: string, path: string): string {
  return `/${locale}${path}`;
}

/**
 * Canónico e alternativos de uma página (caminho sem a língua, "" = página inicial).
 * Só as línguas visíveis: uma língua por abrir não aparece ao Google.
 */
export function pageAlternates(
  locale: string,
  path: string,
  locales: readonly string[],
): { canonical: string; languages: Record<string, string> } {
  const languages: Record<string, string> = {};
  for (const l of locales) languages[l] = localizedPath(l, path);
  if (locales[0]) languages["x-default"] = localizedPath(locales[0], path);
  return { canonical: localizedPath(locale, path), languages };
}

export interface RobotsRules {
  rules: { userAgent: string; allow?: string; disallow: string[] }[];
  sitemap?: string;
}

/**
 * Fora de produção nada se indexa (staging e pré-visualizações da Vercel).
 * Em produção só se fecha o backoffice e a API. As páginas privadas da loja
 * (carrinho, checkout, conta, encomenda, registo…) levam `noindex` na própria
 * página: se o robots as bloqueasse, o Google não as lia e não via o `noindex`.
 */
export function robotsRules(env: AppEnv, baseUrl: string): RobotsRules {
  if (env !== "production") return { rules: [{ userAgent: "*", disallow: ["/"] }] };
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api"] }],
    sitemap: new URL("/sitemap.xml", baseUrl).toString(),
  };
}

export interface SitemapCategory {
  slug: string;
  updatedAt: Date | null;
}
export interface SitemapProduct {
  slug: string;
  categorySlug: string;
  updatedAt: Date | null;
}
export interface SitemapEntry {
  url: string;
  lastModified?: Date;
  alternates?: { languages: Record<string, string> };
}

/**
 * Página inicial, categorias e produtos na loja (o chamador já filtrou: publicados,
 * não arquivados) e páginas legais, em cada língua visível. `/loja` fica de fora:
 * redireciona para a página inicial.
 */
export function sitemapEntries(input: {
  baseUrl: string;
  locales: readonly string[];
  categories: SitemapCategory[];
  products: SitemapProduct[];
}): SitemapEntry[] {
  const { baseUrl, locales } = input;
  const abs = (path: string) => new URL(path, baseUrl).toString();
  const pages: { path: string; lastModified?: Date }[] = [
    { path: "" },
    ...input.categories.map((c) => ({
      path: `/loja/${c.slug}`,
      lastModified: c.updatedAt ?? undefined,
    })),
    ...input.products.map((p) => ({
      path: `/loja/${p.categorySlug}/${p.slug}`,
      lastModified: p.updatedAt ?? undefined,
    })),
    ...LEGAL_PATHS.map((path) => ({ path })),
  ];
  return pages.flatMap(({ path, lastModified }) => {
    const { languages } = pageAlternates(locales[0] ?? "pt", path, locales);
    const absLanguages =
      locales.length > 1
        ? Object.fromEntries(Object.entries(languages).map(([l, p]) => [l, abs(p)]))
        : undefined;
    return locales.map((l) => ({
      url: abs(localizedPath(l, path)),
      ...(lastModified && { lastModified }),
      ...(absLanguages && { alternates: { languages: absLanguages } }),
    }));
  });
}

/**
 * Campos comuns do Open Graph. O Next substitui o `openGraph` do layout pelo da
 * página (não junta), por isso cada página com o seu espalha estes.
 */
export function openGraphBase(intlLocale: string) {
  return { type: "website" as const, siteName: "Habinox", locale: intlLocale.replace("-", "_") };
}

/** JSON-LD para um <script>: o `<` passa a < (os nomes vêm da BD). */
export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export interface CompanyInfo {
  name: string;
  brand: string;
  address: string;
  email: string;
  phone: string;
  postal: { street: string; postalCode: string; locality: string; country: string };
}

/** A empresa, para a página inicial (Google: nome, morada, contactos). */
export function organizationLd(company: CompanyInfo, baseUrl: string) {
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: company.brand.replace(/®/g, "").trim(),
    legalName: company.name,
    url: new URL("/", baseUrl).toString(),
    email: company.email,
    telephone: `+351 ${company.phone}`,
    address: {
      "@type": "PostalAddress",
      streetAddress: company.postal.street,
      postalCode: company.postal.postalCode,
      addressLocality: company.postal.locality,
      addressCountry: company.postal.country,
    },
  };
}

/**
 * Um produto da loja. Cada produto é feito por medida e não tem um preço único: a
 * oferta é o «preço desde» (`AggregateOffer` com `lowPrice`, com IVA), quando há.
 */
export function productLd(input: {
  name: string;
  description: string | null;
  url: string;
  /** Endereços absolutos das fotografias (a primeira é a principal). */
  images: string[];
  category: string;
  brand: string;
  /** «Preço desde», com IVA, em cêntimos (null = sem oferta). */
  fromCents?: number | null;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: input.name,
    ...(input.description && { description: input.description }),
    url: input.url,
    ...(input.images.length > 0 && { image: input.images }),
    category: input.category,
    brand: { "@type": "Brand", name: input.brand.replace(/®/g, "").trim() },
    ...(typeof input.fromCents === "number" && {
      offers: {
        "@type": "AggregateOffer",
        lowPrice: (input.fromCents / 100).toFixed(2),
        priceCurrency: "EUR",
        availability: "https://schema.org/InStock",
        url: input.url,
      },
    }),
  };
}
