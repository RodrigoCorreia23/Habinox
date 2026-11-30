/**
 * Regras "se… então…": do produto (numa versão) ou da biblioteca
 * (sem versão, valem em todos os produtos que usem as opções).
 * E a validação e publicação de uma versão de produto.
 */
import { and, asc, eq, inArray, isNotNull, isNull, max } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import {
  formulaLines,
  materials,
  optionDefinitions,
  optionRules,
  productOptions,
  products,
  productVersions,
} from "@/db/schema";
import type { LocalizedText } from "@/lib/localized";
import { conditionsSchema, ruleEffectSchema, type Rule } from "@/lib/options";
import { type LineKind, type MeasureBounds, tierRange, unusedTiersWarning } from "@/lib/pricing";
import { loadPricingModel } from "./formula";
import { listCurrentVersions, type ProductRef } from "./options";
import { editableVersion, type Result } from "./products";
import { checkPricingModel, modelItemCodes, type VersionIssue } from "./version-check";

export type RuleRow = typeof optionRules.$inferSelect;

export async function listRules(versionId: string | null) {
  return db
    .select()
    .from(optionRules)
    .where(
      versionId
        ? eq(optionRules.productVersionId, versionId)
        : isNull(optionRules.productVersionId),
    )
    .orderBy(asc(optionRules.position));
}

export const ruleInputSchema = z
  .object({
    // Sem condições = vale sempre. A action só deixa passar com a confirmação
    // explícita «Aplicar a todos os produtos» (allProducts=on).
    conditions: conditionsSchema,
    effect: ruleEffectSchema,
    message: z.string().trim().max(300),
  })
  .refine((input) => input.effect.type !== "forbid" || input.message !== "", {
    path: ["message"],
    message: "Escreva a mensagem que o cliente vê",
  });
export type RuleInput = z.infer<typeof ruleInputSchema>;

export async function saveRule(
  versionId: string | null,
  id: string | null,
  input: RuleInput,
): Promise<Result<keyof RuleInput>> {
  return db.transaction(async (tx) => {
    if (versionId && !(await editableVersion(tx, versionId))) {
      return { ok: false, message: "Esta versão já não se pode editar" };
    }
    const message: LocalizedText | null = input.message ? { pt: input.message } : null;
    const scope = versionId
      ? eq(optionRules.productVersionId, versionId)
      : isNull(optionRules.productVersionId);
    if (id) {
      const updated = await tx
        .update(optionRules)
        .set({ conditions: input.conditions, effect: input.effect, message })
        .where(and(eq(optionRules.id, id), scope))
        .returning({ id: optionRules.id });
      if (!updated.length) return { ok: false, message: "Regra não encontrada" };
      return { ok: true, id };
    }
    const [{ last } = { last: null }] = await tx
      .select({ last: max(optionRules.position) })
      .from(optionRules)
      .where(scope);
    const [created] = await tx
      .insert(optionRules)
      .values({
        productVersionId: versionId,
        position: (last ?? -1) + 1,
        conditions: input.conditions,
        effect: input.effect,
        message,
      })
      .returning({ id: optionRules.id });
    return { ok: true, id: created!.id };
  });
}

export async function removeRule(id: string): Promise<Result> {
  return db.transaction(async (tx) => {
    const [rule] = await tx.select().from(optionRules).where(eq(optionRules.id, id));
    if (!rule) return { ok: false, message: "Regra não encontrada" };
    if (rule.productVersionId && !(await editableVersion(tx, rule.productVersionId))) {
      return { ok: false, message: "Esta versão já não se pode editar" };
    }
    await tx.delete(optionRules).where(eq(optionRules.id, id));
    return { ok: true, id };
  });
}

/** Opções de que uma regra fala: as das condições e a que ela afeta. */
export function ruleOptionKeys(rule: Pick<RuleRow, "conditions" | "effect">): string[] {
  const keys = rule.conditions.flatMap((condition) =>
    "value" in condition && typeof condition.value === "object"
      ? [condition.option, condition.value.option]
      : [condition.option],
  );
  if ("option" in rule.effect) keys.push(rule.effect.option);
  return [...new Set(keys)];
}

/**
 * Produtos a que cada regra da biblioteca se aplica: os que usam todas as opções
 * de que a regra fala (na versão publicada ou na que se está a preparar).
 * Devolve id da regra → produtos, por ordem alfabética.
 */
export async function listLibraryRuleProducts(
  rules: Pick<RuleRow, "id" | "conditions" | "effect">[],
): Promise<Map<string, ProductRef[]>> {
  const result = new Map<string, ProductRef[]>();
  const versions = await listCurrentVersions();
  if (versions.size === 0 || rules.length === 0) return result;
  const rows = await db
    .select({ versionId: productOptions.productVersionId, key: optionDefinitions.key })
    .from(productOptions)
    .innerJoin(optionDefinitions, eq(optionDefinitions.id, productOptions.optionId))
    .where(inArray(productOptions.productVersionId, [...versions.keys()]));
  const keysByVersion = new Map<string, Set<string>>();
  for (const row of rows) {
    const keys = keysByVersion.get(row.versionId) ?? new Set<string>();
    keys.add(row.key);
    keysByVersion.set(row.versionId, keys);
  }
  for (const rule of rules) {
    const needed = ruleOptionKeys(rule);
    const found = new Map<string, ProductRef>();
    for (const [versionId, keys] of keysByVersion) {
      if (needed.every((key) => keys.has(key))) {
        const product = versions.get(versionId)!;
        found.set(product.id, product);
      }
    }
    result.set(
      rule.id,
      [...found.values()].sort((a, b) => a.name.localeCompare(b.name, "pt")),
    );
  }
  return result;
}

// ── Validar e publicar ──────────────────────────────────────────────────────

export interface VersionProblems {
  /** Impedem validar/publicar. */
  blocking: string[];
  /** Avisos: não impedem, mas convém ver. */
  warnings: string[];
}

export async function checkVersion(versionId: string): Promise<VersionProblems> {
  const issues = await checkVersionIssues(versionId);
  return {
    blocking: issues.filter((issue) => issue.blocking).map((issue) => issue.message),
    warnings: issues.filter((issue) => !issue.blocking).map((issue) => issue.message),
  };
}

/**
 * Os problemas de uma versão, cada um com o sítio a que diz respeito. A parte
 * pura está em `checkPricingModel`; aqui junta-se o que só a BD sabe.
 */
export async function checkVersionIssues(versionId: string): Promise<VersionIssue[]> {
  const model = await loadPricingModel(versionId);
  if (!model) {
    return [{ blocking: true, message: "Versão não encontrada", where: { kind: "version" } }];
  }
  const [owner] = await db
    .select({ name: products.name, categoryId: products.categoryId, imageUrl: products.imageUrl })
    .from(productVersions)
    .innerJoin(products, eq(products.id, productVersions.productId))
    .where(eq(productVersions.id, versionId));
  const toRule = (row: RuleRow): Rule => ({ conditions: row.conditions, effect: row.effect });
  const [versionRules, libraryRules] = await Promise.all([listRules(versionId), listRules(null)]);
  const issues = checkPricingModel({
    model,
    product: {
      name: owner?.name.pt ?? "",
      categoryId: owner?.categoryId ?? null,
      imageUrl: owner?.imageUrl ?? null,
    },
    productRules: versionRules.map(toRule),
    libraryRules: libraryRules.map(toRule),
  });
  const { options } = model.input;

  // Escalões que nunca se aplicam com as medidas permitidas: aviso, não bloqueia.
  const side = (v: "L" | "H"): MeasureBounds["L"] => {
    const option = options.find((o) => o.type === "dimension" && o.var === v);
    return option ? { min: option.min ?? null, max: option.max ?? null } : null;
  };
  const bounds: MeasureBounds = { L: side("L"), H: side("H") };
  // Todas as linhas, pela ordem do modelo, para a posição bater com a do motor.
  const lineRows = await db
    .select({ label: formulaLines.label, kind: formulaLines.kind, builder: formulaLines.builder })
    .from(formulaLines)
    .where(eq(formulaLines.productVersionId, versionId))
    .orderBy(asc(formulaLines.position));
  lineRows.forEach((line, index) => {
    if (line.builder?.mode !== "tiers") return;
    const warning = unusedTiersWarning(line.builder, tierRange(line.builder.basis, bounds));
    if (!warning) return;
    issues.push({
      blocking: false,
      message: `Linha "${line.label}": ${warning}`,
      where: { kind: "line", index, label: line.label, lineKind: line.kind as LineKind },
    });
  });

  // Artigos que desapareceram do ERP: mantêm o último custo, mas convém rever.
  const codes = modelItemCodes(model);
  if (codes.length > 0) {
    const gone = await db
      .select({ name: materials.name })
      .from(materials)
      .where(and(inArray(materials.erpCode, codes), isNotNull(materials.erpMissingAt)));
    if (gone.length > 0) {
      issues.push({
        blocking: false,
        message: `Desapareceram do ERP (usa-se o último custo): ${gone.map((row) => row.name).join(", ")}`,
        where: { kind: "erp" },
      });
    }
  }
  return issues;
}

/** Rascunho → validada, se não houver problemas que impeçam. */
export async function validateVersion(
  versionId: string,
): Promise<{ ok: boolean; problems: VersionProblems }> {
  const problems = await checkVersion(versionId);
  if (problems.blocking.length > 0) return { ok: false, problems };
  const updated = await db
    .update(productVersions)
    .set({ status: "validated", validatedAt: new Date() })
    .where(and(eq(productVersions.id, versionId), eq(productVersions.status, "draft")))
    .returning({ id: productVersions.id });
  return { ok: updated.length === 1, problems };
}

/** Validada → publicada: passa a ser a versão que a loja mostra. */
export async function publishVersion(versionId: string): Promise<Result> {
  // Volta a verificar: custos e margens podem ter mudado desde a validação.
  const problems = await checkVersion(versionId);
  if (problems.blocking.length > 0) {
    return { ok: false, message: `Há problemas por resolver: ${problems.blocking[0]}` };
  }
  return db.transaction(async (tx) => {
    const [version] = await tx
      .update(productVersions)
      .set({ status: "published", publishedAt: new Date() })
      .where(and(eq(productVersions.id, versionId), eq(productVersions.status, "validated")))
      .returning();
    if (!version) return { ok: false, message: "Só uma versão validada se pode publicar" };
    await tx
      .update(products)
      .set({ publishedVersionId: version.id })
      .where(eq(products.id, version.productId));
    return { ok: true, id: version.id };
  });
}
