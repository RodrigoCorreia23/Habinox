"use client";

import type { ReactNode } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { categoryTransitionName } from "@/lib/provisional-photos";
import { markCategoryReturn } from "./category-return";

/** Endereço da página de uma categoria (`/loja/<categoria>`), não de um produto. */
const CATEGORY_PAGE = /^\/loja\/([^/]+)\/?$/;

/**
 * Ligação de volta às categorias da página inicial. Na página de uma categoria, a
 * capa encolhe até ao cartão dessa categoria (globals.css, "category-close");
 * noutras páginas vai para `fallback` sem animação.
 */
export function CategoryBackLink({
  fallback,
  className,
  ariaLabel,
  children,
}: {
  fallback: string;
  className?: string;
  ariaLabel?: string;
  children: ReactNode;
}) {
  const slug = CATEGORY_PAGE.exec(usePathname())?.[1];
  if (!slug) {
    return (
      <Link href={fallback} className={className} aria-label={ariaLabel}>
        {children}
      </Link>
    );
  }
  return (
    <Link
      href="/#familias"
      className={className}
      aria-label={ariaLabel}
      transitionTypes={["category-close"]}
      onClick={() => markCategoryReturn(categoryTransitionName(decodeURIComponent(slug)))}
    >
      {children}
    </Link>
  );
}
