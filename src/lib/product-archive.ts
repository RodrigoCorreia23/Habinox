/**
 * Arquivar um produto tira-o da loja sem apagar nada: orçamentos, carrinhos e
 * encomendas continuam a apontar para ele (os carrinhos mostram-no como
 * indisponível). Repor devolve-o como estava, com a versão publicada de antes.
 */
export interface ProductArchiveCheck {
  /** true = arquivar; false = repor. */
  archive: boolean;
  categoryArchived: boolean;
  categoryName: string;
}

/** O que impede arquivar ou repor, ou null se se pode. */
export function productArchiveProblem(check: ProductArchiveCheck): string | null {
  if (!check.archive && check.categoryArchived) {
    return `A categoria «${check.categoryName}» está arquivada. Reponha-a primeiro, em Categorias, ou mude o produto de categoria.`;
  }
  return null;
}

/** O que acontece ao arquivar, dito antes de confirmar. */
export function archiveConsequence(published: boolean): string {
  return published
    ? "Deixa de aparecer na loja e quem o tiver no carrinho vê-o como indisponível. As encomendas já feitas não mudam. Pode repô-lo quando quiser, tal como estava."
    : "Ainda não está na loja, por isso nenhum cliente o vê. Sai da lista de produtos ativos; pode repô-lo quando quiser.";
}
