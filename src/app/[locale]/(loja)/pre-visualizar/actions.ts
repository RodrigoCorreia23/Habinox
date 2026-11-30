"use server";

import { z } from "zod";
import { routing } from "@/i18n/routing";
import { log } from "@/lib/log";
import { getSession } from "@/server/auth/session";
import { priceVersion, type QuoteResult } from "@/server/store/catalog";

const inputSchema = z.record(
  z.string().regex(/^[a-z][a-z0-9_]*$/),
  z.union([z.string().max(80), z.number().finite(), z.boolean()]),
);

/**
 * Preço ao vivo da pré-visualização («Ver como o cliente»), sobre qualquer versão,
 * rascunho incluído. Os ids das server actions são públicos, por isso o papel de
 * admin verifica-se aqui em cada chamada (a página não chega). Devolve só os
 * totais e os factos visíveis ao cliente: nunca a decomposição nem os custos.
 * Não grava nada; o carrinho continua preso à versão publicada.
 */
export async function previewQuoteAction(
  versionId: string,
  locale: string,
  input: unknown,
): Promise<QuoteResult | null> {
  const session = await getSession();
  if (session?.user.role !== "admin") return null;
  if (!z.uuid().safeParse(versionId).success) return null;
  if (!(routing.locales as readonly string[]).includes(locale)) return null;
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return null;
  try {
    const priced = await priceVersion(versionId, parsed.data, locale);
    if (!priced || !priced.ok) return priced;
    return {
      ok: true,
      netCents: priced.netCents,
      vatCents: priced.vatCents,
      totalCents: priced.totalCents,
      facts: priced.facts,
    };
  } catch (error) {
    log.error("shop.preview_quote_failed", { versionId, error });
    return null;
  }
}
