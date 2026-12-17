import { describe, expect, it } from "vitest";
import {
  jsonLdScript,
  openGraphBase,
  organizationLd,
  pageAlternates,
  productLd,
  robotsRules,
  sitemapEntries,
} from "@/lib/seo";

const BASE = "https://habinox.pt";

describe("productLd com «preço desde»", () => {
  const base = {
    name: "Portão de correr",
    description: null,
    url: `${BASE}/pt/loja/portoes/correr`,
    images: [],
    category: "Portões",
    brand: "HABINOX®",
  };

  it("oferta com o preço mais baixo, com IVA, em euros", () => {
    expect(productLd({ ...base, fromCents: 129045 }).offers).toEqual({
      "@type": "AggregateOffer",
      lowPrice: "1290.45",
      priceCurrency: "EUR",
      availability: "https://schema.org/InStock",
      url: base.url,
    });
  });

  it("sem preço, sem oferta", () => {
    expect(productLd({ ...base, fromCents: null })).not.toHaveProperty("offers");
  });
});

describe("pageAlternates", () => {
  it("canónico na língua da página e alternativos só nas línguas visíveis", () => {
    expect(pageAlternates("en", "/loja/portoes", ["pt", "en"])).toEqual({
      canonical: "/en/loja/portoes",
      languages: {
        pt: "/pt/loja/portoes",
        en: "/en/loja/portoes",
        "x-default": "/pt/loja/portoes",
      },
    });
  });

  it("página inicial", () => {
    expect(pageAlternates("pt", "", ["pt"]).canonical).toBe("/pt");
  });
});

describe("robotsRules", () => {
  it("fora de produção não se indexa nada", () => {
    for (const env of ["development", "staging"] as const) {
      expect(robotsRules(env, BASE)).toEqual({
        rules: [{ userAgent: "*", disallow: ["/"] }],
      });
    }
  });

  it("em produção só fecha o backoffice e a API (o resto usa noindex na página)", () => {
    const robots = robotsRules("production", BASE);
    expect(robots.rules[0]!.allow).toBe("/");
    expect(robots.rules[0]!.disallow).toEqual(["/admin", "/api"]);
    expect(robots.sitemap).toBe("https://habinox.pt/sitemap.xml");
  });
});

describe("sitemapEntries", () => {
  const published = new Date("2026-12-01T10:00:00Z");
  const input = {
    baseUrl: BASE,
    categories: [{ slug: "portoes", updatedAt: null }],
    products: [{ slug: "portao-de-correr", categorySlug: "portoes", updatedAt: published }],
  };

  it("inicial, categorias, produtos e páginas legais, sem /loja", () => {
    const urls = sitemapEntries({ ...input, locales: ["pt"] }).map((entry) => entry.url);
    expect(urls).toEqual([
      "https://habinox.pt/pt",
      "https://habinox.pt/pt/loja/portoes",
      "https://habinox.pt/pt/loja/portoes/portao-de-correr",
      "https://habinox.pt/pt/termos",
      "https://habinox.pt/pt/privacidade",
      "https://habinox.pt/pt/cookies",
    ]);
  });

  it("data da publicação no produto; só uma língua → sem alternativos", () => {
    const entries = sitemapEntries({ ...input, locales: ["pt"] });
    expect(entries[2]!.lastModified).toBe(published);
    expect(entries[0]!.lastModified).toBeUndefined();
    expect(entries.every((entry) => entry.alternates === undefined)).toBe(true);
  });

  it("várias línguas: uma entrada por língua, com os alternativos absolutos", () => {
    const entries = sitemapEntries({ ...input, locales: ["pt", "es"] });
    expect(entries).toHaveLength(12);
    expect(entries[1]).toMatchObject({
      url: "https://habinox.pt/es",
      alternates: {
        languages: {
          pt: "https://habinox.pt/pt",
          es: "https://habinox.pt/es",
          "x-default": "https://habinox.pt/pt",
        },
      },
    });
  });
});

describe("JSON-LD", () => {
  it("escapa o < dos textos que vêm da BD", () => {
    const html = jsonLdScript(
      productLd({
        name: "Portão </script><script>alert(1)</script>",
        description: null,
        url: `${BASE}/pt/loja/p/x`,
        images: [],
        category: "Portões",
        brand: "HABINOX®",
      }),
    );
    expect(html).not.toContain("<");
    expect(JSON.parse(html).name).toBe("Portão </script><script>alert(1)</script>");
  });

  it("produto sem preço (feito por medida) e marca sem o ®", () => {
    const ld = productLd({
      name: "Portão",
      description: "Folha única",
      url: `${BASE}/pt/loja/p/x`,
      images: [`${BASE}/media/x.webp`, `${BASE}/media/y.webp`],
      category: "Portões",
      brand: "HABINOX®",
    });
    expect(ld).not.toHaveProperty("offers");
    expect(ld.brand.name).toBe("HABINOX");
    expect(ld.image).toEqual([`${BASE}/media/x.webp`, `${BASE}/media/y.webp`]);
  });

  it("empresa com a morada por partes", () => {
    const ld = organizationLd(
      {
        name: "Empresa, Lda.",
        brand: "MARCA®",
        address: "Rua 1, 4740-016 Esposende",
        email: "geral@exemplo.pt",
        phone: "253 000 000",
        postal: { street: "Rua 1", postalCode: "4740-016", locality: "Esposende", country: "PT" },
      },
      BASE,
    );
    expect(ld).toMatchObject({
      "@type": "LocalBusiness",
      name: "MARCA",
      url: "https://habinox.pt/",
      telephone: "+351 253 000 000",
      address: { postalCode: "4740-016", addressCountry: "PT" },
    });
  });
});

it("openGraphBase: língua no formato do Open Graph", () => {
  expect(openGraphBase("pt-PT")).toEqual({ type: "website", siteName: "Habinox", locale: "pt_PT" });
});
