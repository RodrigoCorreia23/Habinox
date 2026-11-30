"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Volta a pedir a página quando o separador volta a ficar visível: o Bruno muda o
 * rascunho no backoffice, regressa a este separador e vê já a versão nova.
 */
export function RefreshOnFocus() {
  const router = useRouter();
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [router]);
  return null;
}
