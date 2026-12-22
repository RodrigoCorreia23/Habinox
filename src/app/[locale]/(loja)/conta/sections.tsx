import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { COMPANY } from "@/content/legal/company";
import { intlLocale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { objectPosition } from "@/lib/images";
import { formatEuros } from "@/lib/money";
import type { CartLine } from "@/server/store/cart";

/** Número de telefone para o `tel:` (sem espaços, com o indicativo de Portugal). */
const telHref = (number: string) => `tel:+351${number.replace(/\s+/g, "")}`;

/**
 * Os orçamentos guardados (o carrinho da conta): o que o cliente configurou e ainda
 * não encomendou, com o preço em vigor e até quando fica garantido.
 */
export async function QuotesSection({
  lines,
  totalCents,
  locale,
}: {
  lines: CartLine[];
  totalCents: number;
  locale: string;
}) {
  const t = await getTranslations("Account.quotes");
  const tc = await getTranslations("Shop.cart");
  const money = (cents: number) => formatEuros(cents, intlLocale(locale));
  const date = new Intl.DateTimeFormat(intlLocale(locale), {
    day: "numeric",
    month: "long",
    timeZone: "Europe/Lisbon",
  });
  const available = lines.filter((line) => !line.unavailable);

  return (
    <section aria-labelledby="orcamentos">
      <div className="flex items-baseline justify-between gap-6">
        <h2 id="orcamentos" className="font-display text-[clamp(32px,4vw,48px)] leading-none">
          {t("title")}
        </h2>
        <p className="text-night-faint shrink-0 font-mono text-sm whitespace-nowrap tabular-nums">
          {t("count", { count: lines.length })}
        </p>
      </div>
      <p className="text-night-muted mt-4 max-w-xl leading-relaxed">{t("help")}</p>

      <ul className="border-night-line divide-night-line mt-8 divide-y border-y">
        {lines.map((line) => {
          const choices = line.summary
            .map((choice) => `${choice.name} ${choice.value}`)
            .join(" · ");
          const body = (
            <>
              <div className="bg-night-surface relative aspect-[4/5] w-full self-start overflow-hidden">
                {line.imageUrl && (
                  <Image
                    src={line.imageUrl}
                    alt=""
                    fill
                    sizes="96px"
                    className="object-cover"
                    style={{ objectPosition: objectPosition(line.imageFocus) }}
                  />
                )}
              </div>
              <div className="min-w-0 self-center">
                <p className="font-display group-hover:text-amber text-xl transition-colors md:text-2xl">
                  {line.productName}
                  {line.quantity > 1 && (
                    <span className="text-night-faint ml-2 font-mono text-base">
                      × {line.quantity}
                    </span>
                  )}
                </p>
                {choices && (
                  <p className="text-night-muted mt-1.5 line-clamp-2 font-mono text-xs leading-relaxed">
                    {choices}
                  </p>
                )}
                {line.unavailable ? (
                  <p className="text-night-error mt-2 text-sm">{tc("unavailable")}</p>
                ) : line.repriced ? (
                  <p className="text-amber mt-2 text-sm">
                    {tc("repriced", { amount: money(line.repriced.previousTotalCents) })}
                  </p>
                ) : (
                  <p className="text-night-faint mt-2 text-xs">
                    {t("validUntil", { date: date.format(line.validUntil) })}
                  </p>
                )}
                {line.unitTotalCents !== null && (
                  <p className="mt-3 font-mono text-lg tabular-nums md:hidden">
                    {money(line.unitTotalCents * line.quantity)}
                  </p>
                )}
              </div>
              <div className="hidden self-center text-right md:block">
                {line.unitTotalCents !== null && (
                  <p className="font-mono text-lg tabular-nums">
                    {money(line.unitTotalCents * line.quantity)}
                  </p>
                )}
              </div>
            </>
          );
          const grid =
            "grid grid-cols-[72px_1fr] gap-x-5 py-6 md:grid-cols-[96px_1fr_auto] md:gap-x-8";
          return (
            <li key={line.id}>
              {line.productUrl ? (
                <Link href={line.productUrl} className={`group ${grid}`}>
                  {body}
                </Link>
              ) : (
                <div className={grid}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>

      <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-4">
        {available.length > 0 && (
          <Link
            href="/checkout"
            className="bg-amber text-on-amber hover:bg-amber-hover inline-flex min-h-14 items-center px-8 font-medium transition-colors"
          >
            {tc("checkout")} ·{" "}
            <span className="ml-1.5 font-mono tabular-nums">{money(totalCents)}</span>
          </Link>
        )}
        <Link
          href="/carrinho"
          className="text-night-soft hover:text-amber decoration-night-line-strong hover:decoration-amber text-sm underline underline-offset-4 transition-colors"
        >
          {t("edit")}
        </Link>
      </div>
    </section>
  );
}

/** Contactos da oficina, ao lado das encomendas (por baixo, no telemóvel). */
export async function HelpAside() {
  const t = await getTranslations("Account.help");
  const th = await getTranslations("Home.contacts");
  const link =
    "hover:text-amber decoration-night-line-strong hover:decoration-amber underline underline-offset-4 transition-colors";
  return (
    <aside aria-labelledby="ajuda" className="lg:col-span-4">
      <div className="border-night-line border-t pt-8 lg:sticky lg:top-8">
        <h2 id="ajuda" className="font-display text-[28px] leading-tight">
          {t("title")}
        </h2>
        <p className="text-night-muted mt-4 leading-relaxed">{t("text")}</p>
        <dl className="mt-8 grid gap-5">
          <div>
            <dt className="text-night-faint font-mono text-xs tracking-[0.08em] uppercase">
              {th("phone")}
            </dt>
            <dd className="mt-1.5 text-lg tabular-nums">
              <a href={telHref(COMPANY.phone)} className={link}>
                {COMPANY.phone}
              </a>
            </dd>
          </div>
          <div>
            <dt className="text-night-faint font-mono text-xs tracking-[0.08em] uppercase">
              {th("mobile")}
            </dt>
            <dd className="mt-1.5 text-lg tabular-nums">
              <a href={telHref(COMPANY.mobile)} className={link}>
                {COMPANY.mobile}
              </a>
            </dd>
          </div>
          <div>
            <dt className="text-night-faint font-mono text-xs tracking-[0.08em] uppercase">
              {t("email")}
            </dt>
            <dd className="mt-1.5 text-lg">
              <a href={`mailto:${COMPANY.email}`} className={link}>
                {COMPANY.email}
              </a>
            </dd>
          </div>
        </dl>
        <p className="text-night-faint mt-6 text-sm leading-relaxed">{th("hours")}</p>
      </div>
    </aside>
  );
}
