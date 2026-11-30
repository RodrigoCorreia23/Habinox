/**
 * Construtor de produto: o produto visto como o Bruno o pensa — divisões
 * (Altura, Motorização, Cor…), as opções de cada uma, o artigo e a margem de
 * cada opção, e a «Base do produto» (o que entra sempre). Por baixo escreve nas
 * tabelas de sempre (option_definitions do produto, product_options,
 * formula_lines com `builder` e `margin`), por isso o motor de preços, as
 * regras, as versões e a loja não mudam.
 */
import { and, asc, eq, inArray, isNotNull, isNull, max, or } from "drizzle-orm";
import { db } from "@/db/client";
import {
  formulaLines,
  materials,
  optionDefinitions,
  optionValues,
  productOptions,
  productOptionValues,
  productVersions,
  sectors,
} from "@/db/schema";
import type { LocalizedText } from "@/lib/localized";
import { type Condition, keyFromName, suggestVarName } from "@/lib/options";
import { BASIS_NEEDS, type BuilderSpec, builderExpression } from "@/lib/pricing/builder";
import {
  editableVersion,
  isSystemVar,
  normalizeOptionOrder,
  type Result,
  SYSTEM_MEASURES,
} from "./products";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const LOCKED: Result = { ok: false, message: "Esta versão já não se pode editar" };

export type DivisionType = "dimension" | "number" | "choice" | "boolean";
export type Role = "width" | "height" | "other";

export interface BuilderCost {
  lineId: string;
  source: "material" | "sector";
  itemId: string;
  itemName: string;
  unit: string;
  spec: BuilderSpec;
  /** Fração em texto ("0.3000"); null = por escrever. */
  margin: string | null;
}

export interface BuilderValue {
  id: string;
  key: string;
  name: string;
  isDefault: boolean;
  cost: BuilderCost | null;
}

export interface BuilderDivision {
  productOptionId: string;
  optionId: string;
  key: string;
  name: string;
  type: DivisionType;
  /** Divisão deste produto (editável); false = opção partilhada da biblioteca. */
  owned: boolean;
  role: Role;
  unit: string | null;
  min: number | null;
  max: number | null;
  step: number | null;
  required: boolean;
  values: BuilderValue[];
}

export interface BuilderData {
  divisions: BuilderDivision[];
  base: (BuilderCost & { label: string })[];
  /** Linhas de fórmula escritas à mão (vista avançada). */
  advancedLines: number;
  hasWidth: boolean;
  hasHeight: boolean;
}

const MEASURE_TYPES: ReadonlySet<string> = new Set(["dimension", "number"]);

const roleOf = (variable: string | null): Role =>
  variable === "L" ? "width" : variable === "H" ? "height" : "other";

function lineValue(conditions: Condition[]): { option: string; value: string } | null {
  const [only] = conditions;
  if (conditions.length !== 1 || !only || only.op !== "in" || only.values.length !== 1) return null;
  return { option: only.option, value: only.values[0]! };
}

export async function getBuilderData(versionId: string): Promise<BuilderData> {
  const [version] = await db
    .select({ productId: productVersions.productId })
    .from(productVersions)
    .where(eq(productVersions.id, versionId));
  const optionRows = await db
    .select({ productOption: productOptions, option: optionDefinitions })
    .from(productOptions)
    .innerJoin(optionDefinitions, eq(optionDefinitions.id, productOptions.optionId))
    .where(eq(productOptions.productVersionId, versionId))
    .orderBy(asc(productOptions.position));
  const allowed = optionRows.length
    ? await db
        .select({ allowed: productOptionValues, value: optionValues })
        .from(productOptionValues)
        .innerJoin(optionValues, eq(optionValues.id, productOptionValues.optionValueId))
        .where(
          inArray(
            productOptionValues.productOptionId,
            optionRows.map((row) => row.productOption.id),
          ),
        )
        .orderBy(asc(productOptionValues.position))
    : [];
  const lines = await db
    .select({ line: formulaLines, material: materials, sector: sectors })
    .from(formulaLines)
    .leftJoin(materials, eq(materials.id, formulaLines.materialId))
    .leftJoin(sectors, eq(sectors.id, formulaLines.sectorId))
    .where(eq(formulaLines.productVersionId, versionId))
    .orderBy(asc(formulaLines.position));

  const toCost = (row: (typeof lines)[number]): BuilderCost | null => {
    const { line, material, sector } = row;
    if (!line.builder) return null;
    if (sector) {
      return {
        lineId: line.id,
        source: "sector",
        itemId: sector.id,
        itemName: sector.name,
        unit: "h",
        spec: line.builder,
        margin: line.margin,
      };
    }
    if (material) {
      return {
        lineId: line.id,
        source: "material",
        itemId: material.id,
        itemName: material.name,
        unit: material.unit,
        spec: line.builder,
        margin: line.margin,
      };
    }
    return null;
  };

  const costByValue = new Map<string, BuilderCost>();
  const base: BuilderData["base"] = [];
  let advancedLines = 0;
  for (const row of lines) {
    if (!row.line.builder) {
      advancedLines++;
      continue;
    }
    const cost = toCost(row);
    if (!cost) continue;
    const link = lineValue(row.line.conditions);
    if (link) costByValue.set(`${link.option}|${link.value}`, cost);
    else if (row.line.conditions.length === 0) base.push({ ...cost, label: row.line.label });
    else advancedLines++;
  }

  const divisions: BuilderDivision[] = optionRows.map(({ productOption, option }) => ({
    productOptionId: productOption.id,
    optionId: option.id,
    key: option.key,
    name: option.name.pt,
    type: option.type as DivisionType,
    owned: option.productId !== null && option.productId === version?.productId,
    role: roleOf(productOption.var),
    unit: option.unit,
    min: productOption.min,
    max: productOption.max,
    step: productOption.step,
    required: productOption.required,
    values: allowed
      .filter((row) => row.allowed.productOptionId === productOption.id)
      .map((row) => ({
        id: row.value.id,
        key: row.value.key,
        name: row.value.label.pt,
        isDefault: row.allowed.isDefault,
        cost: costByValue.get(`${option.key}|${row.value.key}`) ?? null,
      })),
  }));

  return {
    divisions,
    base,
    advancedLines,
    hasWidth: divisions.some((d) => d.role === "width"),
    hasHeight: divisions.some((d) => d.role === "height"),
  };
}

/** Artigos do ERP e secções da oficina para escolher. */
export async function listBuilderSources() {
  const [articles, workshop] = await Promise.all([
    db
      .select({
        id: materials.id,
        name: materials.name,
        code: materials.erpCode,
        unit: materials.unit,
        cost: materials.cost,
        family: materials.erpFamily,
      })
      .from(materials)
      .where(isNull(materials.erpMissingAt))
      .orderBy(asc(materials.name)),
    db
      .select({ id: sectors.id, name: sectors.name, rateCents: sectors.hourlyRateCents })
      .from(sectors)
      .where(isNull(sectors.archivedAt))
      .orderBy(asc(sectors.name)),
  ]);
  return { articles, sectors: workshop };
}

// ── Divisões ────────────────────────────────────────────────────────────────

async function uniqueKey(
  tx: Tx,
  productId: string,
  name: string,
  table: "option" | "value",
  optionId?: string,
) {
  const base = keyFromName(name) || (table === "option" ? "divisao" : "opcao");
  const existing =
    table === "option"
      ? await tx
          .select({ key: optionDefinitions.key })
          .from(optionDefinitions)
          .where(eq(optionDefinitions.productId, productId))
      : await tx
          .select({ key: optionValues.key })
          .from(optionValues)
          .where(eq(optionValues.optionId, optionId!));
  const taken = new Set(existing.map((row) => row.key));
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}_${n}`)) return `${base}_${n}`;
}

async function freeVar(
  tx: Tx,
  versionId: string,
  wanted: string | null,
  name: string,
  except?: string,
  reserved: string[] = [],
) {
  const rows = await tx
    .select({ var: productOptions.var, key: optionDefinitions.key, id: productOptions.id })
    .from(productOptions)
    .innerJoin(optionDefinitions, eq(optionDefinitions.id, productOptions.optionId))
    .where(eq(productOptions.productVersionId, versionId));
  const others = rows.filter((row) => row.id !== except);
  const taken = [
    ...reserved,
    ...others.flatMap((row) => (row.var ? [row.var, row.key] : [row.key])),
  ];
  if (wanted && !taken.map((t) => t.toUpperCase()).includes(wanted)) return wanted;
  return suggestVarName(name, wanted ? [...taken, wanted] : taken);
}

async function productOf(tx: Tx, versionId: string) {
  const [row] = await tx
    .select({ productId: productVersions.productId })
    .from(productVersions)
    .where(eq(productVersions.id, versionId));
  return row?.productId ?? null;
}

/** Nome igual ao de uma medida do sistema («largura», «Altura»…): o cliente veria duas. */
const SYSTEM_NAMES: ReadonlySet<string> = new Set(SYSTEM_MEASURES.map((measure) => measure.key));
const isSystemName = (name: string) => SYSTEM_NAMES.has(keyFromName(name));
const SYSTEM_NAME_MESSAGE =
  "«Largura» e «Altura» são as medidas do sistema (passo 1): dê outro nome a esta medida";

/**
 * Acrescenta uma divisão própria do produto (no assistente, uma medida extra).
 * Nunca fica com L nem H: essas são do sistema e criam-se no passo 1.
 */
export async function addDivision(
  versionId: string,
  input: { name: string; type: DivisionType },
): Promise<Result> {
  return db.transaction(async (tx) => {
    if (!(await editableVersion(tx, versionId))) return LOCKED;
    const productId = await productOf(tx, versionId);
    if (!productId) return { ok: false, message: "Produto não encontrado" };
    if ((input.type === "dimension" || input.type === "number") && isSystemName(input.name))
      return { ok: false, message: SYSTEM_NAME_MESSAGE };
    const key = await uniqueKey(tx, productId, input.name, "option");
    const [option] = await tx
      .insert(optionDefinitions)
      .values({
        key,
        name: { pt: input.name } satisfies LocalizedText,
        type: input.type,
        unit: input.type === "dimension" ? "mm" : null,
        display: input.type === "choice" ? "pills" : null,
        productId,
      })
      .returning({ id: optionDefinitions.id });
    const [{ last } = { last: null }] = await tx
      .select({ last: max(productOptions.position) })
      .from(productOptions)
      .where(eq(productOptions.productVersionId, versionId));
    // L e H são do sistema: uma medida extra nunca fica com elas (ex.: «Lado» → L).
    const variable =
      input.type === "dimension" || input.type === "number"
        ? await freeVar(tx, versionId, null, input.name, undefined, ["L", "H"])
        : null;
    const [created] = await tx
      .insert(productOptions)
      .values({
        productVersionId: versionId,
        optionId: option!.id,
        position: (last ?? -1) + 1,
        required: input.type !== "boolean",
        var: variable,
        step: input.type === "dimension" ? 10 : null,
      })
      .returning({ id: productOptions.id });
    // Medidas antes das escolhas (as cores precisam do m²).
    await normalizeOptionOrder(tx, versionId);
    return { ok: true, id: created!.id };
  });
}

/** O nome só se muda numa divisão deste produto (as da biblioteca mudam-se em Opções). */
export async function updateDivision(
  versionId: string,
  productOptionId: string,
  input: {
    name?: string;
    min?: number | null;
    max?: number | null;
    step?: number | null;
    required?: boolean;
  },
): Promise<Result> {
  return db.transaction(async (tx) => {
    if (!(await editableVersion(tx, versionId))) return LOCKED;
    const productId = await productOf(tx, versionId);
    const [row] = await tx
      .select({ productOption: productOptions, option: optionDefinitions })
      .from(productOptions)
      .innerJoin(optionDefinitions, eq(optionDefinitions.id, productOptions.optionId))
      .where(
        and(eq(productOptions.id, productOptionId), eq(productOptions.productVersionId, versionId)),
      );
    if (!row) return { ok: false, message: "Divisão não encontrada" };
    // Largura e altura do sistema: só os limites mudam (o m² é sempre L × H).
    if (row.option.type === "dimension" && isSystemVar(row.productOption.var)) {
      const renamed = input.name !== undefined && input.name !== row.option.name.pt;
      if (renamed || input.required === false)
        return {
          ok: false,
          message: "A largura e a altura são do sistema: só se mudam o mínimo, o máximo e o passo",
        };
    }

    if (input.name !== undefined && input.name !== row.option.name.pt) {
      if (row.option.productId !== productId) {
        return { ok: false, message: "Esta divisão vem da biblioteca: o nome muda-se em Opções" };
      }
      if (MEASURE_TYPES.has(row.option.type) && isSystemName(input.name))
        return { ok: false, message: SYSTEM_NAME_MESSAGE };
      await tx
        .update(optionDefinitions)
        .set({ name: { ...row.option.name, pt: input.name } })
        .where(eq(optionDefinitions.id, row.option.id));
    }

    const changes: Partial<typeof productOptions.$inferInsert> = {};
    if (input.min !== undefined) changes.min = input.min;
    if (input.max !== undefined) changes.max = input.max;
    if (input.step !== undefined) changes.step = input.step;
    if (input.required !== undefined) changes.required = input.required;
    if (
      (changes.min ?? row.productOption.min) !== null &&
      (changes.max ?? row.productOption.max) !== null &&
      (changes.min ?? row.productOption.min)! > (changes.max ?? row.productOption.max)!
    ) {
      return { ok: false, message: "O mínimo não pode ser maior do que o máximo" };
    }
    if (Object.keys(changes).length > 0) {
      await tx.update(productOptions).set(changes).where(eq(productOptions.id, productOptionId));
    }
    return { ok: true, id: productOptionId };
  });
}

/** Tira a divisão do produto, com as linhas de custo das suas opções. */
export async function removeDivision(versionId: string, productOptionId: string): Promise<Result> {
  return db.transaction(async (tx) => {
    if (!(await editableVersion(tx, versionId))) return LOCKED;
    const [row] = await tx
      .select({ key: optionDefinitions.key, type: optionDefinitions.type, var: productOptions.var })
      .from(productOptions)
      .innerJoin(optionDefinitions, eq(optionDefinitions.id, productOptions.optionId))
      .where(
        and(eq(productOptions.id, productOptionId), eq(productOptions.productVersionId, versionId)),
      );
    if (!row) return { ok: false, message: "Divisão não encontrada" };
    if (row.type === "dimension" && isSystemVar(row.var))
      return {
        ok: false,
        message:
          "A largura e a altura são do sistema: tiram-se no passo 1 («Leva largura e altura?»)",
      };
    const lines = await tx
      .select({ id: formulaLines.id, conditions: formulaLines.conditions })
      .from(formulaLines)
      .where(and(eq(formulaLines.productVersionId, versionId), isNotNull(formulaLines.builder)));
    const linked = lines.filter((line) => lineValue(line.conditions)?.option === row.key);
    if (linked.length)
      await tx.delete(formulaLines).where(
        inArray(
          formulaLines.id,
          linked.map((l) => l.id),
        ),
      );
    await tx.delete(productOptions).where(eq(productOptions.id, productOptionId));
    return { ok: true, id: productOptionId };
  });
}

// ── Custos (opções e base) ──────────────────────────────────────────────────

export interface CostInput {
  source: "material" | "sector";
  itemId: string;
  spec: BuilderSpec;
  /** Fração em texto; null = por escrever (o produto não publica). */
  margin: string | null;
}

async function checkCost(tx: Tx, versionId: string, input: CostInput) {
  const roles = await tx
    .select({ var: productOptions.var })
    .from(productOptions)
    .where(
      and(
        eq(productOptions.productVersionId, versionId),
        or(eq(productOptions.var, "L"), eq(productOptions.var, "H")),
      ),
    );
  const has = new Set(roles.map((row) => row.var));
  const missing = BASIS_NEEDS[input.spec.basis].filter((v) => !has.has(v));
  if (missing.length) {
    const names = missing.map((v) => (v === "L" ? "a largura" : "a altura")).join(" e ");
    return `Para contar assim, marque nas medidas qual é ${names}`;
  }
  if (input.source === "material") {
    const [material] = await tx.select().from(materials).where(eq(materials.id, input.itemId));
    if (!material) return "Esse artigo já não existe no ERP";
    return { unit: material.unit, kind: "material" as const, name: material.name };
  }
  const [sector] = await tx.select().from(sectors).where(eq(sectors.id, input.itemId));
  if (!sector) return "Essa secção da oficina já não existe";
  return { unit: "h", kind: "labour" as const, name: sector.name };
}

async function nextLinePosition(tx: Tx, versionId: string) {
  const [{ last } = { last: null }] = await tx
    .select({ last: max(formulaLines.position) })
    .from(formulaLines)
    .where(eq(formulaLines.productVersionId, versionId));
  return (last ?? -1) + 1;
}

/** Linha da Base do produto (entra sempre). lineId null = nova. */
export async function saveBaseLine(
  versionId: string,
  lineId: string | null,
  label: string,
  input: CostInput,
): Promise<Result> {
  return db.transaction(async (tx) => {
    if (!(await editableVersion(tx, versionId))) return LOCKED;
    const checked = await checkCost(tx, versionId, input);
    if (typeof checked === "string") return { ok: false, message: checked };
    const values = {
      label: label || checked.name,
      kind: checked.kind,
      quantityExpr: builderExpression(input.spec),
      unit: checked.unit,
      conditions: [] as Condition[],
      materialId: input.source === "material" ? input.itemId : null,
      sectorId: input.source === "sector" ? input.itemId : null,
      articleOptionId: null,
      margin: input.margin,
      builder: input.spec,
    };
    if (lineId) {
      const updated = await tx
        .update(formulaLines)
        .set(values)
        .where(and(eq(formulaLines.id, lineId), eq(formulaLines.productVersionId, versionId)))
        .returning({ id: formulaLines.id });
      if (!updated.length) return { ok: false, message: "Linha não encontrada" };
      return { ok: true, id: lineId };
    }
    const [created] = await tx
      .insert(formulaLines)
      .values({
        productVersionId: versionId,
        position: await nextLinePosition(tx, versionId),
        ...values,
      })
      .returning({ id: formulaLines.id });
    return { ok: true, id: created!.id };
  });
}

export async function removeBaseLine(versionId: string, lineId: string): Promise<Result> {
  return db.transaction(async (tx) => {
    if (!(await editableVersion(tx, versionId))) return LOCKED;
    await tx
      .delete(formulaLines)
      .where(and(eq(formulaLines.id, lineId), eq(formulaLines.productVersionId, versionId)));
    return { ok: true, id: lineId };
  });
}
