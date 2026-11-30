import { beforeEach, describe, expect, it, vi } from "vitest";

// saveLine (vista Avançado) com a BD simulada: interessa o que vai para o UPDATE.
const setCalls: Record<string, unknown>[] = [];
const insertCalls: Record<string, unknown>[] = [];
const tx = {
  update: () => ({
    set: (columns: Record<string, unknown>) => {
      setCalls.push(columns);
      return { where: () => ({ returning: async () => [{ id: LINE }] }) };
    },
  }),
  select: () => ({ from: () => ({ where: async () => [{ last: 2 }] }) }),
  insert: () => ({
    values: (values: Record<string, unknown>) => {
      insertCalls.push(values);
      return { returning: async () => [{ id: LINE }] };
    },
  }),
  delete: () => ({ where: async () => undefined }),
};
vi.mock("@/db/client", () => ({
  db: { transaction: (fn: (t: typeof tx) => unknown) => fn(tx) },
}));
vi.mock("@/server/catalog/products", () => ({
  editableVersion: async () => ({ id: VERSION, status: "draft" }),
  listVersionOptions: async () => [],
}));

const { saveLine } = await import("@/server/catalog/formula");

const VERSION = "6f1f2c3a-8b4d-4e5f-9a0b-1c2d3e4f5a6b";
const LINE = "7a1f2c3a-8b4d-4e5f-9a0b-1c2d3e4f5a6c";
const SECTOR = "8b1f2c3a-8b4d-4e5f-9a0b-1c2d3e4f5a6d";

const input = {
  label: "Serralharia",
  kind: "labour" as const,
  quantityExpr: "escaloes(L * H; 15; 2; 30; 5; 9)",
  unit: "h",
  conditions: [],
  source: "fixed" as const,
  sectorId: SECTOR,
  materialId: null,
  articleOptionId: null,
  mapping: [],
};

beforeEach(() => {
  setCalls.length = 0;
  insertCalls.length = 0;
});

describe("saveLine (Avançado)", () => {
  it("editar uma linha do construtor (ex.: com escalões) tira-lhe o builder", async () => {
    const result = await saveLine(VERSION, LINE, input);
    expect(result).toEqual({ ok: true, id: LINE });
    expect(setCalls).toHaveLength(1);
    // builder a null: o construtor deixa de mostrar os escalões antigos e passa
    // a contá-la como linha avançada; a fórmula gravada é a que o motor usa.
    expect(setCalls[0]).toMatchObject({ builder: null, quantityExpr: input.quantityExpr });
    // A margem da linha não é tocada (não está nas colunas gravadas).
    expect(setCalls[0]).not.toHaveProperty("margin");
  });

  it("uma linha nova do Avançado nasce sem builder", async () => {
    await saveLine(VERSION, null, input);
    expect(insertCalls[0]).toMatchObject({ builder: null, position: 3 });
  });
});
