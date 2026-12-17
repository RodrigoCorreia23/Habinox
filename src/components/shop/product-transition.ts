/**
 * Nome da passagem animada da fotografia do produto: o cartão em que se carregou
 * (página da categoria) e a fotografia grande da página do produto.
 */
export const PRODUCT_PHOTO_TRANSITION = "produto-foto";

/** `sizes` da fotografia grande da página do produto (galeria). */
export const GALLERY_PHOTO_SIZES = "(min-width: 1024px) 58vw, 100vw";

/**
 * Enquanto a página do produto não chega, o resto da página escurece e a fotografia
 * que flutua fica visível (`html[data-product-opening]`, CSS em globals.css). A página
 * do produto tira a marca ao montar, antes de a passagem tirar a imagem final.
 */
export function startProductOpening() {
  document.documentElement.dataset.productOpening = "";
}

export function clearProductOpening() {
  delete document.documentElement.dataset.productOpening;
}
