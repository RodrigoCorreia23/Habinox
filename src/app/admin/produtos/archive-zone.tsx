"use client";

import { useTransition } from "react";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { Button } from "@/components/ui/button";
import { archiveConsequence } from "@/lib/product-archive";
import { archiveProductAction } from "./actions";

/**
 * Arquivar um produto: tem efeito comercial (sai da loja), por isso pede
 * confirmação num diálogo que diz o efeito (DESIGN.md › Confirmações).
 */
export function ArchiveProductButton({
  productId,
  name,
  published,
}: {
  productId: string;
  name: string;
  published: boolean;
}) {
  return (
    <ConfirmDialog
      trigger={
        <Button type="button" variant="outline">
          Arquivar produto
        </Button>
      }
      title={`Arquivar «${name}»?`}
      confirmLabel="Arquivar"
      onConfirm={async () => {
        await archiveProductAction(productId, true);
      }}
    >
      <p>{archiveConsequence(published)}</p>
    </ConfirmDialog>
  );
}

/** «Repor» de um produto arquivado; o resultado chega num toast. */
export function RestoreProductButton({ productId }: { productId: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      pending={pending}
      pendingLabel="A repor…"
      onClick={() =>
        startTransition(async () => {
          await archiveProductAction(productId, false);
        })
      }
    >
      Repor produto
    </Button>
  );
}
