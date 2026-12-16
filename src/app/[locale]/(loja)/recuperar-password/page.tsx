import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AuthCard } from "@/components/auth/auth-card";
import { Link } from "@/i18n/navigation";
import { ForgotPasswordForm } from "./forgot-password-form";

// Página de conta: fica fora do Google (o robots.txt não a bloqueia, para o noindex ser lido).
export const metadata: Metadata = { robots: { index: false } };

export default async function ForgotPasswordPage({
  params,
}: PageProps<"/[locale]/recuperar-password">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Auth");

  return (
    <AuthCard
      title={t("forgot.title")}
      accent={t("forgot.accent")}
      footer={
        <Link
          href="/entrar"
          className="text-night-text decoration-night-line-strong hover:text-amber min-h-11 underline underline-offset-4"
        >
          {t("forgot.back")}
        </Link>
      }
    >
      <ForgotPasswordForm />
    </AuthCard>
  );
}
