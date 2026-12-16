/**
 * Galeria de fotografias de um produto: ordem e limites. Puro; o serviço
 * (src/server/catalog/product-photos.ts) grava a ordem que daqui sai.
 * A primeira fotografia é a principal (o cartão 4:5 da grelha da loja).
 */

/** Máximo de fotografias por produto (limita o armazenamento). */
export const MAX_PRODUCT_PHOTOS = 12;

export type PhotoMove = "up" | "down" | "first";

/**
 * Nova ordem depois de mover uma fotografia: "up"/"down" troca com a vizinha,
 * "first" passa-a a principal. Devolve null se o id não existir; a mesma
 * ordem se não houver para onde mover.
 */
export function movePhoto(ids: readonly string[], id: string, move: PhotoMove): string[] | null {
  const from = ids.indexOf(id);
  if (from === -1) return null;
  const to = move === "first" ? 0 : move === "up" ? from - 1 : from + 1;
  if (to < 0 || to >= ids.length || to === from) return [...ids];
  const next = ids.filter((other) => other !== id);
  next.splice(to, 0, id);
  return next;
}

/** Mensagem se já não cabem mais fotografias; null se ainda cabem `adding`. */
export function photoLimitProblem(current: number, adding = 1): string | null {
  if (current + adding <= MAX_PRODUCT_PHOTOS) return null;
  return `Cada produto pode ter até ${MAX_PRODUCT_PHOTOS} fotografias. Remova uma antes de acrescentar outra.`;
}
