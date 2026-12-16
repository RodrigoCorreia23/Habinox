import type { MetadataRoute } from "next";
import { routing } from "@/i18n/routing";
import { sitemapEntries } from "@/lib/seo";
import { listSitemapContent, siteUrl } from "@/server/seo";

// Lê a BD a cada pedido: o que o Bruno publica aparece logo, e o build não precisa da BD.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const content = await listSitemapContent();
  return sitemapEntries({ baseUrl: siteUrl(), locales: routing.locales, ...content });
}
