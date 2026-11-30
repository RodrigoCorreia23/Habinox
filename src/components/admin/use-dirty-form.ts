"use client";

import { useCallback, useEffect, useState } from "react";

const LEAVE_MESSAGE = "Tem alterações por guardar. Sair sem guardar?";

/**
 * Alterações por guardar num formulário: dirty passa a true ao primeiro input,
 * volta a false com reset ou markClean() (depois de guardar). Enquanto houver
 * alterações, o browser pergunta antes de sair da página.
 *
 * `guardLinks`: pergunta também ao carregar numa ligação interna (next/link
 * navega sem recarregar, por isso o `beforeunload` não dispara). Serve para
 * formulários que partilham a página com ligações de navegação, como o passo 1
 * do assistente de produto («Seguinte», a barra de passos).
 */
export function useDirtyForm({ guardLinks = false }: { guardLinks?: boolean } = {}) {
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Browsers antigos precisam de returnValue para mostrar a pergunta.
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => {
    if (!dirty || !guardLinks) return;
    // Na fase de captura, antes do next/link: se o Bruno não confirmar, a ligação
    // fica marcada como tratada (defaultPrevented) e o next/link não navega.
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement)) return;
      if ((link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const url = new URL(link.href, window.location.href);
      // Fora do site o beforeunload já pergunta; uma âncora na mesma página não perde nada.
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search)
        return;
      if (window.confirm(LEAVE_MESSAGE)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [dirty, guardLinks]);

  const markDirty = useCallback(() => setDirty(true), []);
  const markClean = useCallback(() => setDirty(false), []);

  return {
    dirty,
    formProps: { onInput: markDirty, onChange: markDirty, onReset: markClean },
    markClean,
  };
}
