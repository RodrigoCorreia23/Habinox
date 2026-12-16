import type { MetadataRoute } from "next";
import { env } from "@/env";
import { robotsRules } from "@/lib/seo";
import { siteUrl } from "@/server/seo";

// Depende do ambiente (fora de produção, nada se indexa): lido no pedido, não no build.
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  return robotsRules(env.NEXT_PUBLIC_APP_ENV, siteUrl());
}
