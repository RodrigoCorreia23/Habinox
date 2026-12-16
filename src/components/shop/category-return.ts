/**
 * Volta da página de uma categoria às categorias da página inicial: a capa encolhe
 * até ao cartão dessa categoria. Quem sai marca o nome da passagem; as filas da
 * página inicial leem-no ao montar, para dar esse nome ao cartão no mesmo render.
 */
let pending: string | null = null;

export function markCategoryReturn(transitionName: string) {
  pending = transitionName;
}

export function peekCategoryReturn(): string | null {
  return pending;
}

export function clearCategoryReturn() {
  pending = null;
}
