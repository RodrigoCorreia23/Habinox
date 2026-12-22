"use client";

import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

// «Sair» do cabeçalho da loja e da página inicial: termina a sessão e volta ao início.
export function SignOutButton({ label, className }: { label: string; className?: string }) {
  const locale = useLocale();
  const router = useRouter();

  async function onClick() {
    await authClient.signOut();
    router.push(`/${locale}`);
    router.refresh();
  }

  return (
    <button type="button" onClick={onClick} className={className}>
      {label}
    </button>
  );
}
