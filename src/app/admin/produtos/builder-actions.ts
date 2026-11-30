"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { log } from "@/lib/log";
import { percentToFraction } from "@/lib/percent";
import { BASES, type BuilderSpec, parseBuilderNumber, tierSpecSchema } from "@/lib/pricing/builder";
import { requireAdmin } from "@/server/auth/session";
import {
  addDivision,
  type CostInput,
  type DivisionType,
  removeBaseLine,
  removeDivision,
  saveBaseLine,
  updateDivision,
} from "@/server/catalog/builder";
import {
  attachLibraryOption,
  moveChoiceOption,
  setHasMeasures,
  setOfferedValues,
} from "@/server/catalog/products";
import { translateInBackground } from "@/server/catalog/translations";

export type BuilderState = { ok: boolean; message?: string; id?: string };

const uuid = z.uuid();
const name = z.string().trim().min(1, "Escreva o nome").max(80, "Até 80 caracteres");

async function guard(productId: string, ...ids: (string | null)[]) {
  const session = await requireAdmin(`/admin/produtos/${productId}`);
  const valid = [productId, ...ids].every((id) => id === null || uuid.safeParse(id).success);
  return valid ? session : null;
}

function done(productId: string, result: { ok: boolean; message?: string; id?: string }) {
  revalidatePath(`/admin/produtos/${productId}`);
  return result.ok ? { ok: true, id: result.id } : { ok: false, message: result.message };
}

const INVALID: BuilderState = { ok: false, message: "Pedido inválido" };

export async function addDivisionAction(
  productId: string,
  versionId: string,
  rawName: string,
  type: DivisionType,
): Promise<BuilderState> {
  const session = await guard(productId, versionId);
  if (!session) return INVALID;
  const parsed = name.safeParse(rawName);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message };
  if (type !== "dimension" && type !== "choice") return INVALID;
  const result = await addDivision(versionId, { name: parsed.data, type });
  log.info("builder.division_added", { productId, versionId, type, userId: session.user.id });
  if (result.ok) translateInBackground();
  return done(productId, result);
}

/** mm escritos pelo Bruno: "1 000" → 1000; vazio → null. */
function mm(value: string | undefined): number | null | undefined | false {
  if (value === undefined) return undefined;
  const text = value.replace(/[\s  ]/g, "");
  if (text === "") return null;
  if (!/^\d{1,6}$/.test(text)) return false;
  return Number(text);
}

export async function updateDivisionAction(
  productId: string,
  versionId: string,
  productOptionId: string,
  patch: {
    name?: string;
    min?: string;
    max?: string;
    step?: string;
    required?: boolean;
  },
): Promise<BuilderState> {
  const session = await guard(productId, versionId, productOptionId);
  if (!session) return INVALID;
  const input: Parameters<typeof updateDivision>[2] = {};
  if (patch.name !== undefined) {
    const parsed = name.safeParse(patch.name);
    if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message };
    input.name = parsed.data;
  }
  for (const field of ["min", "max", "step"] as const) {
    const value = mm(patch[field]);
    if (value === false) return { ok: false, message: "Escreva um número inteiro de milímetros" };
    if (value !== undefined) input[field] = value;
  }
  if (patch.required !== undefined) input.required = patch.required;
  const result = await updateDivision(versionId, productOptionId, input);
  log.info("builder.division_updated", { productId, productOptionId, userId: session.user.id });
  if (result.ok && input.name) translateInBackground();
  return done(productId, result);
}

export async function removeDivisionAction(
  productId: string,
  versionId: string,
  productOptionId: string,
): Promise<BuilderState> {
  const session = await guard(productId, versionId, productOptionId);
  if (!session) return INVALID;
  const result = await removeDivision(versionId, productOptionId);
  log.info("builder.division_removed", { productId, productOptionId, userId: session.user.id });
  return done(productId, result);
}

export interface CostPayload {
  source: "material" | "sector";
  itemId: string;
  /** "tiers" = por escalões da base; ausente ou "linear" = fixo + fator × base. */
  mode?: "linear" | "tiers";
  basis: string;
  factor: string;
  fixed: string;
  /** Só por escalões: «até» e quantidade como o Bruno os escreveu ("15", "2,5"). */
  bands?: { upTo: string; quantity: string }[];
  above?: string;
  /** Percentagem escrita ("30", "12,5"); vazio = por escrever. */
  margin: string;
}

function parseCost(payload: CostPayload): CostInput | string {
  if (payload.source !== "material" && payload.source !== "sector") return "Escolha o artigo";
  if (!uuid.safeParse(payload.itemId).success) return "Escolha o artigo";
  const spec = parseSpec(payload);
  if (typeof spec === "string") return spec;
  let margin: string | null = null;
  if (payload.margin.trim() !== "") {
    const parsed = percentToFraction(payload.margin);
    if (!parsed.ok) return parsed.message;
    margin = parsed.fraction;
  }
  return { source: payload.source, itemId: payload.itemId, spec, margin };
}

/** Como conta: linear (fixo + fator × base) ou por escalões (validados com Zod). */
function parseSpec(payload: CostPayload): BuilderSpec | string {
  if (payload.mode === "tiers") {
    const parsed = tierSpecSchema.safeParse({
      mode: "tiers",
      basis: payload.basis,
      bands: payload.bands,
      above: payload.above,
    });
    if (!parsed.success) return parsed.error.issues[0]?.message ?? "Escreva os escalões a subir";
    return parsed.data;
  }
  if (payload.mode !== undefined && payload.mode !== "linear") return "Escolha como conta";
  if (!(BASES as readonly string[]).includes(payload.basis)) return "Escolha como conta";
  const factor = parseBuilderNumber(payload.factor, "1");
  const fixed = parseBuilderNumber(payload.fixed, "0");
  if (factor === null || fixed === null) return "Escreva números positivos (ex.: 2 ou 0,5)";
  if (Number(factor) === 0 && Number(fixed) === 0) return "A quantidade não pode ser zero";
  return { basis: payload.basis as BuilderSpec["basis"], factor, fixed };
}

export async function saveBaseLineAction(
  productId: string,
  versionId: string,
  lineId: string | null,
  label: string,
  payload: CostPayload,
): Promise<BuilderState> {
  const session = await guard(productId, versionId, lineId);
  if (!session) return INVALID;
  const input = parseCost(payload);
  if (typeof input === "string") return { ok: false, message: input };
  const result = await saveBaseLine(versionId, lineId, label.trim().slice(0, 80), input);
  log.info("builder.base_line", {
    productId,
    lineId: result.ok ? result.id : lineId,
    userId: session.user.id,
  });
  return done(productId, result);
}

export async function removeBaseLineAction(
  productId: string,
  versionId: string,
  lineId: string,
): Promise<BuilderState> {
  if (!(await guard(productId, versionId, lineId))) return INVALID;
  return done(productId, await removeBaseLine(versionId, lineId));
}

// ── Assistente: «leva medidas» e opções da biblioteca ───────────────────────

export async function setHasMeasuresAction(
  productId: string,
  versionId: string,
  hasMeasures: boolean,
): Promise<BuilderState> {
  const session = await guard(productId, versionId);
  if (!session || typeof hasMeasures !== "boolean") return INVALID;
  const result = await setHasMeasures(versionId, hasMeasures);
  log.info("builder.has_measures", { productId, versionId, hasMeasures, userId: session.user.id });
  return done(productId, result);
}

export async function attachLibraryOptionAction(
  productId: string,
  versionId: string,
  optionId: string,
): Promise<BuilderState> {
  const session = await guard(productId, versionId, optionId);
  if (!session) return INVALID;
  const result = await attachLibraryOption(versionId, optionId);
  log.info("builder.option_attached", { productId, versionId, optionId, userId: session.user.id });
  return done(productId, result);
}

const offeredSchema = z.object({
  allowed: z.array(z.uuid()).max(500),
  defaultValueId: z.uuid().nullable(),
});

export async function setOfferedValuesAction(
  productId: string,
  versionId: string,
  productOptionId: string,
  allowed: string[],
  defaultValueId: string | null,
): Promise<BuilderState> {
  const session = await guard(productId, versionId, productOptionId);
  if (!session) return INVALID;
  const parsed = offeredSchema.safeParse({ allowed, defaultValueId });
  if (!parsed.success) return INVALID;
  const result = await setOfferedValues(
    versionId,
    productOptionId,
    [...new Set(parsed.data.allowed)],
    parsed.data.defaultValueId,
  );
  log.info("builder.values_offered", { productId, productOptionId, userId: session.user.id });
  return done(productId, result);
}

export async function moveChoiceOptionAction(
  productId: string,
  versionId: string,
  productOptionId: string,
  direction: -1 | 1,
): Promise<BuilderState> {
  const session = await guard(productId, versionId, productOptionId);
  if (!session || (direction !== -1 && direction !== 1)) return INVALID;
  const result = await moveChoiceOption(versionId, productOptionId, direction);
  return done(productId, result);
}
