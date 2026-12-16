/**
 * Fotografias PROVISÓRIAS das categorias (Unsplash, ilustrativas, do protótipo):
 * usadas enquanto a categoria não tem imagem própria. Trocar pelas fotografias das
 * obras da Habinox antes de abrir a loja.
 */
const PROVISIONAL_PHOTOS = [
  "portao-geometrico",
  "escada-corrimao-luz",
  "guarda-varanda",
  "chamine-chapeus",
  "caixa-correio",
  "portao-correr-cinza",
  "portao-pedonal",
  "escada-caracol",
  "guarda-preta",
  "portao-ripas",
  "escada-madeira-luz",
  "portao-perfurado",
].map((name) => `/home/provisorio/${name}.webp`);

/** Fotografias provisórias por família, para a categoria não ficar com a de outra. */
const BY_FAMILY: [RegExp, string[]][] = [
  [
    /port/,
    [
      "portao-geometrico",
      "portao-correr-cinza",
      "portao-pedonal",
      "portao-ripas",
      "portao-perfurado",
    ],
  ],
  [/escad/, ["escada-corrimao-luz", "escada-caracol", "escada-madeira-luz"]],
  [/guard|corrim/, ["guarda-varanda", "guarda-preta"]],
  [/chamin|chapeu/, ["chamine-chapeus"]],
  [/caix|correio/, ["caixa-correio"]],
];

function hashOf(text: string): number {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash;
}

/**
 * A mesma fotografia para a mesma categoria em todo o site (página inicial e capa
 * da categoria), escolhida pelo endereço: a passagem de uma para a outra anima a
 * mesma imagem. Se o endereço disser a família (portões, escadas…), usa uma dessa.
 */
export function provisionalCategoryPhoto(slug: string): string {
  const hash = hashOf(slug);
  const family = BY_FAMILY.find(([pattern]) => pattern.test(slug))?.[1];
  if (family) return `/home/provisorio/${family[hash % family.length]}.webp`;
  return PROVISIONAL_PHOTOS[hash % PROVISIONAL_PHOTOS.length]!;
}

/**
 * Nome da passagem animada da capa da categoria. É sempre o mesmo: a capa tem-no
 * sempre e, na página inicial, só o cartão que se abre (ou aquele a que se volta)
 * o recebe. Assim a capa faz par com o cartão e também com a capa de outra
 * categoria (categoria ↔ subcategoria).
 */
export const CATEGORY_COVER_TRANSITION = "categoria-capa";

/** Identifica o cartão de cada categoria na página inicial (para a volta). */
export function categoryTransitionName(slug: string): string {
  return `categoria-${slug.replace(/[^a-z0-9-]/gi, "-")}`;
}
