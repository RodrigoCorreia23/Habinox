import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { COMPANY } from "@/content/legal/company";
import { intlLocale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { objectPosition } from "@/lib/images";
import { localize } from "@/lib/localized";
import { formatEuros } from "@/lib/money";
import { CUSTOMER_STAGES, isOrderStatus, stageIndex } from "@/lib/orders/state";
import { provisionalCategoryPhoto } from "@/lib/provisional-photos";
import { requireUser } from "@/server/auth/session";
import { listOrdersForUser } from "@/server/orders/read";
import { getMarketingConsent } from "@/server/privacy";
import { getCartView } from "@/server/store/cart";
import { listStoreCategories } from "@/server/store/catalog";
import { getCurrentCart } from "@/server/store/current-cart";
import { HelpAside, QuotesSection } from "./sections";
import { MarketingToggle } from "./marketing-toggle";
import { SignOutButton } from "./sign-out-button";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/conta">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Account" });
  return { title: `${t("title")} · Habinox`, robots: { index: false } };
}

const dateFormat = (locale: string) =>
  new Intl.DateTimeFormat(intlLocale(locale), {
    dateStyle: "long",
    timeZone: "Europe/Lisbon",
  });

/** Primeiro nome para a saudação; sem nome (ou com o email no nome), sem nome. */
function firstName(name: string, email: string): string | null {
  const first = name.trim().split(/\s+/)[0] ?? "";
  if (!first || first.includes("@") || name.trim() === email) return null;
  return first;
}

/** Colunas da grelha das famílias, para não sobrarem lugares vazios: 1 ocupa a largura,
 *  2 e 4 em duas colunas, as outras em três. */
function familyColumns(count: number): string {
  if (count === 1) return "";
  return count === 2 || count === 4 ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3";
}

const footerLink =
  "text-night-soft hover:text-amber cursor-pointer underline decoration-night-line-strong underline-offset-4 transition-colors hover:decoration-amber";

export default async function AccountPage({ params }: PageProps<"/[locale]/conta">) {
  const { locale } = await params;
  const money = (cents: number) => formatEuros(cents, intlLocale(locale));
  setRequestLocale(locale);
  const session = await requireUser(`/${locale}/conta`, locale);
  // Um admin não tem encomendas nem consentimentos de cliente: a "conta" dele é o backoffice.
  if (session.user.role === "admin") redirect("/admin");
  const t = await getTranslations("Account");
  const ts = await getTranslations("Shop.order");
  const te = await getTranslations("Email.status");
  const [orders, marketing, cart] = await Promise.all([
    listOrdersForUser(session.user.id),
    getMarketingConsent(session.user.id),
    getCurrentCart(),
  ]);
  // Orçamentos guardados: o carrinho da conta, com o preço em vigor de cada linha.
  const cartView = cart ? await getCartView(cart.id, locale) : null;
  const cartLines = cartView?.lines ?? [];
  // As famílias da loja (só as de cima), para começar ou para ver outros produtos.
  const families = (await listStoreCategories(locale)).filter((c) => !c.parentId).slice(0, 6);
  const name = firstName(session.user.name, session.user.email);

  return (
    <main className="pb-24 md:pb-36">
      {/* A escada iluminada da página inicial (o estado em que a loja abre), escurecida em
          baixo e à esquerda para a saudação se ler, como o herói da loja. */}
      <header className="relative flex h-[clamp(420px,62vh,640px)] items-end overflow-hidden">
        <Image
          src="/home/1920/a14.webp"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-[72%_50%]"
        />
        <div
          aria-hidden
          className="from-night via-night/55 absolute inset-0 bg-gradient-to-t via-35% to-transparent to-75%"
        />
        <div
          aria-hidden
          className="from-night/80 absolute inset-0 bg-gradient-to-r to-transparent to-60%"
        />
        <div className="relative mx-auto w-full max-w-[1440px] px-5 pb-10 md:px-14 md:pb-14">
          <p className="text-night-soft font-mono text-xs tracking-[0.08em] uppercase">
            {t("title")}
          </p>
          <h1 className="font-display mt-5 text-[clamp(44px,6vw,80px)] leading-[0.98]">
            {name ? t("greeting", { name }) : t("greetingNoName")}
          </h1>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-1">
            <p className="text-night-soft text-sm">{session.user.email}</p>
            <SignOutButton />
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-[1440px] px-5 md:px-14">
        <div className="mt-14 grid gap-x-16 gap-y-20 md:mt-20 lg:grid-cols-12">
          <div className="grid content-start gap-20 lg:col-span-8">
            {cartLines.length > 0 && cartView && (
              <QuotesSection lines={cartLines} totalCents={cartView.totalCents} locale={locale} />
            )}
            <section aria-labelledby="encomendas">
              <div className="flex items-baseline justify-between gap-6">
                <h2
                  id="encomendas"
                  className="font-display text-[clamp(32px,4vw,48px)] leading-none"
                >
                  {t("orders")}
                </h2>
                {orders.length > 0 && (
                  <p className="text-night-faint shrink-0 font-mono text-sm whitespace-nowrap tabular-nums">
                    {t("ordersCount", { count: orders.length })}
                  </p>
                )}
              </div>

              {orders.length === 0 ? (
                <p className="text-night-muted mt-8 text-lg">{t("noOrders")}</p>
              ) : (
                <ul className="border-night-line divide-night-line mt-8 divide-y border-y">
                  {orders.map((order) => {
                    const [first, ...rest] = order.products;
                    const productName = first ? localize(first.name, locale) : null;
                    const current = stageIndex(order.status);
                    const status = isOrderStatus(order.status)
                      ? ts(`statuses.${order.status}`)
                      : order.status;
                    return (
                      <li key={order.id}>
                        <Link
                          href={`/encomenda/${order.number}`}
                          aria-label={t("open", { number: order.number })}
                          className="group grid grid-cols-[72px_1fr] gap-x-5 gap-y-5 py-7 md:grid-cols-[96px_1fr_auto] md:gap-x-8"
                        >
                          <div className="bg-night-surface relative aspect-[4/5] w-full self-start overflow-hidden md:row-span-2">
                            {first?.imageUrl && (
                              <Image
                                src={first.imageUrl}
                                alt=""
                                fill
                                sizes="96px"
                                className="object-cover"
                                style={{ objectPosition: objectPosition(first.imageFocus) }}
                              />
                            )}
                          </div>

                          <div className="min-w-0 self-center">
                            <p className="text-night-faint font-mono text-xs tracking-[0.08em]">
                              {order.number}
                            </p>
                            <p className="font-display group-hover:text-amber mt-2 truncate text-xl transition-colors md:text-2xl">
                              {productName && rest.length > 0
                                ? t("moreProducts", { name: productName, count: rest.length })
                                : (productName ?? t("items", { count: order.items }))}
                            </p>
                            <p className="text-night-faint mt-1.5 text-sm">
                              {t("placedOn", { date: dateFormat(locale).format(order.createdAt) })}{" "}
                              · {t("items", { count: order.items })}
                            </p>
                            <p className="mt-3 font-mono text-lg tabular-nums md:hidden">
                              {money(order.totalCents)}
                            </p>
                          </div>

                          {/* Linha de fabrico, como nos emails; fora dela (cancelada, expirada) só o estado. */}
                          <div className="col-span-2 self-center md:col-span-1 md:col-start-2 md:row-start-2">
                            {current >= 0 ? (
                              <ol
                                aria-label={te("stateLabel", {
                                  stage: te(`stages.${order.status}`),
                                })}
                                className="grid grid-cols-6 gap-1.5"
                              >
                                {CUSTOMER_STAGES.map((stage, index) => (
                                  <li
                                    key={stage}
                                    aria-current={index === current ? "step" : undefined}
                                    className="min-w-0"
                                  >
                                    <div
                                      className={
                                        index === current
                                          ? "bg-amber h-0.5"
                                          : index < current
                                            ? "bg-night-text h-0.5"
                                            : "bg-night-line h-0.5"
                                      }
                                    />
                                    <p
                                      className={`mt-2.5 hidden truncate font-mono text-[10px] tracking-[0.06em] uppercase sm:block ${
                                        index === current
                                          ? "text-amber"
                                          : index < current
                                            ? "text-night-soft"
                                            : "text-night-faint"
                                      }`}
                                    >
                                      {te(`stages.${stage}`)}
                                    </p>
                                  </li>
                                ))}
                              </ol>
                            ) : null}
                            {current >= 0 ? (
                              <p
                                aria-hidden
                                className="text-amber mt-2.5 font-mono text-xs tracking-[0.08em] uppercase sm:hidden"
                              >
                                {te(`stages.${order.status}`)}
                              </p>
                            ) : (
                              <p className="text-night-muted font-mono text-xs tracking-[0.08em] uppercase">
                                {status}
                              </p>
                            )}
                          </div>

                          <div className="hidden self-center text-right md:col-start-3 md:row-start-1 md:block">
                            <p className="font-mono text-lg tabular-nums">
                              {money(order.totalCents)}
                            </p>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {families.length > 0 && (
              <section aria-labelledby="familias">
                <div className="flex items-baseline justify-between gap-6">
                  <h2
                    id="familias"
                    className="font-display text-[clamp(32px,4vw,48px)] leading-none"
                  >
                    {orders.length > 0 || cartLines.length > 0
                      ? t("discover.titleMore")
                      : t("discover.title")}
                  </h2>
                  <Link
                    href="/#familias"
                    className={`${footerLink} shrink-0 text-sm whitespace-nowrap`}
                  >
                    {t("browse")}
                  </Link>
                </div>
                <p className="text-night-muted mt-4 max-w-xl leading-relaxed">
                  {t("discover.help")}
                </p>
                <ul className={`mt-10 grid gap-x-6 gap-y-10 ${familyColumns(families.length)}`}>
                  {families.map((family) => (
                    <li key={family.id}>
                      <Link href={`/loja/${family.slug}`} className="group block">
                        <div className="bg-night-surface relative aspect-[4/3] overflow-hidden">
                          <Image
                            src={family.imageUrl ?? provisionalCategoryPhoto(family.slug)}
                            alt=""
                            fill
                            sizes="(min-width: 1024px) 30vw, (min-width: 640px) 50vw, 100vw"
                            className="object-cover transition-transform duration-[1.1s] ease-[cubic-bezier(.16,1,.3,1)] group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                            style={{
                              objectPosition: objectPosition(
                                family.imageUrl ? family.imageFocus : null,
                              ),
                            }}
                          />
                        </div>
                        <p className="font-display group-hover:text-amber mt-4 flex items-baseline justify-between gap-4 text-2xl transition-colors">
                          {family.name}
                          <span
                            aria-hidden
                            className="text-night-faint group-hover:text-amber text-base transition-[color,transform] group-hover:translate-x-1"
                          >
                            →
                          </span>
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <HelpAside />
        </div>

        {/* Privacidade discreta: o contacto comercial é opcional (RGPD, art. 7.º) e
          retira-se aqui tão facilmente como se deu no registo. */}
        <footer className="border-night-line mt-20 border-t pt-8 md:mt-28">
          <div className="grid max-w-5xl gap-x-12 gap-y-4 text-sm sm:grid-cols-3">
            <details>
              <summary className={`${footerLink} list-none [&::-webkit-details-marker]:hidden`}>
                {t("privacy.preferences")}
              </summary>
              <div className="mt-5 max-w-xl">
                <MarketingToggle granted={marketing === true} />
              </div>
            </details>
            <details>
              <summary className={`${footerLink} list-none [&::-webkit-details-marker]:hidden`}>
                {t("privacy.eraseTitle")}
              </summary>
              <p className="text-night-muted mt-5 max-w-xl leading-relaxed">
                {t.rich("privacy.erase", {
                  email: COMPANY.email,
                  mail: (chunks) => (
                    <a
                      href={`mailto:${COMPANY.email}?subject=${encodeURIComponent(t("privacy.eraseSubject"))}`}
                      className={footerLink}
                    >
                      {chunks}
                    </a>
                  ),
                })}
              </p>
            </details>
            <Link href="/privacidade" className={`${footerLink} justify-self-start`}>
              {t("privacy.policy")}
            </Link>
          </div>
        </footer>
      </div>
    </main>
  );
}
