/**
 * A largura (L) e a altura (H) do sistema: o Bruno não as cria, não as apaga,
 * não lhes muda o nome nem a letra e não as torna opcionais (o m² é sempre
 * L × H). Só mudam o mínimo, o máximo e o passo. Puro.
 */

export const SYSTEM_VARS = ["L", "H"] as const;
export type SystemVar = (typeof SYSTEM_VARS)[number];

export const isSystemVar = (value: string | null | undefined): value is SystemVar =>
  value === "L" || value === "H";

/** Uma linha do produto é medida do sistema: uma dimensão com a letra L ou H. */
export const isSystemMeasure = (row: { type: string; var: string | null }) =>
  row.type === "dimension" && isSystemVar(row.var);

export const SYSTEM_MEASURE_LOCKED =
  "A largura e a altura são do sistema: só se mudam o mínimo, o máximo e o passo";
export const SYSTEM_MEASURE_REMOVE =
  "A largura e a altura são do sistema: tiram-se no passo 1 («Leva largura e altura?»)";
export const SYSTEM_VAR_RESERVED =
  "L e H são a largura e a altura do sistema (passo 1): escolha outro nome para a fórmula";

/**
 * Pode esta mudança (letra e «obrigatória») fazer-se nesta opção do produto?
 * null = sim; senão, a mensagem. Uma medida do sistema mantém a letra e fica
 * obrigatória; nenhuma outra opção fica com L ou H.
 */
export function systemMeasureChangeError(
  row: { type: string; var: string | null },
  next: { var: string | null; required: boolean },
): string | null {
  if (isSystemMeasure(row)) {
    return next.var !== row.var || !next.required ? SYSTEM_MEASURE_LOCKED : null;
  }
  // Uma letra que já tinha (dados antigos) não se recusa; só não se atribui de novo.
  if (next.var !== null && next.var !== row.var && isSystemVar(next.var.toUpperCase()))
    return SYSTEM_VAR_RESERVED;
  return null;
}
