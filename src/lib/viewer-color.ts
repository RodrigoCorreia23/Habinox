/**
 * Cor das peças «acabamento» no visualizador 3D. Puro.
 *
 * Regra: a primeira opção de escolha **visível** (as regras podem escondê-la, ex.:
 * inox esconde a cor) cujo valor escolhido tem cor de amostra (`swatchHex`).
 * Sem nenhuma, null: o modelo fica com o aspeto metálico neutro.
 */
export interface ViewerColorOption {
  key: string;
  type: string;
  values: { key: string; swatchHex: string | null }[];
}

const HEX = /^#[0-9a-f]{6}$/i;

export function viewerColor(
  options: readonly ViewerColorOption[],
  values: Readonly<Record<string, unknown>>,
  visible: (key: string) => boolean,
): string | null {
  for (const option of options) {
    if (option.type !== "choice" || !visible(option.key)) continue;
    const chosen = values[option.key];
    const hex = option.values.find((value) => value.key === chosen)?.swatchHex;
    if (hex && HEX.test(hex)) return hex.toLowerCase();
  }
  return null;
}
