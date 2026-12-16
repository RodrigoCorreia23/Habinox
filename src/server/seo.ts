import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { categories, products, productVersions } from "@/db/schema";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { env } from "@/env";
import type { SitemapCategory, SitemapProduct } from "@/lib/seo";
import { listStoreCategories } from "@/server/store/catalog";

/** URL pública da loja (a mesma que o Better Auth usa nos links dos emails). */
export const siteUrl = () => env.BETTER_AUTH_URL;

/**
 * O que entra no sitemap: as categorias que a loja mostra (com produtos) e os
 * produtos publicados, não arquivados e numa categoria não arquivada (os mesmos
 * filtros de getStoreProduct). A data é a da publicação da versão na loja.
 */
export async function listSitemapContent(): Promise<{
  categories: SitemapCategory[];
  products: SitemapProduct[];
}> {
  const [storeCategories, rows] = await Promise.all([
    listStoreCategories(DEFAULT_LOCALE),
    db
      .select({
        slug: products.slug,
        categorySlug: categories.slug,
        publishedAt: productVersions.publishedAt,
      })
      .from(products)
      .innerJoin(categories, eq(categories.id, products.categoryId))
      .innerJoin(productVersions, eq(productVersions.id, products.publishedVersionId))
      .where(and(isNull(products.archivedAt), isNull(categories.archivedAt))),
  ]);
  return {
    categories: storeCategories.map((c) => ({ slug: c.slug, updatedAt: null })),
    products: rows.map((row) => ({
      slug: row.slug,
      categorySlug: row.categorySlug,
      updatedAt: row.publishedAt,
    })),
  };
}
