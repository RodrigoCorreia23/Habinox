import { describe, expect, it } from "vitest";
import {
  isSystemMeasure,
  measureUsage,
  SYSTEM_MEASURE_LOCKED,
  SYSTEM_VAR_RESERVED,
  systemMeasureChangeError,
} from "@/lib/options";

describe("largura e altura do sistema", () => {
  const width = { type: "dimension", var: "L" };
  const colour = { type: "choice", var: null };
  const depth = { type: "dimension", var: "P" };

  it("só uma dimensão com L ou H é do sistema", () => {
    expect(isSystemMeasure(width)).toBe(true);
    expect(isSystemMeasure({ type: "dimension", var: "H" })).toBe(true);
    expect(isSystemMeasure({ type: "number", var: "L" })).toBe(false);
    expect(isSystemMeasure(depth)).toBe(false);
  });

  it("na largura do sistema só mudam os limites: a letra fica e é obrigatória", () => {
    expect(systemMeasureChangeError(width, { var: "L", required: true })).toBeNull();
    expect(systemMeasureChangeError(width, { var: "X", required: true })).toBe(
      SYSTEM_MEASURE_LOCKED,
    );
    expect(systemMeasureChangeError(width, { var: null, required: true })).toBe(
      SYSTEM_MEASURE_LOCKED,
    );
    expect(systemMeasureChangeError(width, { var: "L", required: false })).toBe(
      SYSTEM_MEASURE_LOCKED,
    );
  });

  it("nenhuma outra opção fica com L ou H", () => {
    expect(systemMeasureChangeError(depth, { var: "L", required: true })).toBe(SYSTEM_VAR_RESERVED);
    expect(systemMeasureChangeError(depth, { var: "h", required: true })).toBe(SYSTEM_VAR_RESERVED);
    expect(systemMeasureChangeError(depth, { var: "P", required: false })).toBeNull();
    expect(systemMeasureChangeError(colour, { var: null, required: true })).toBeNull();
  });
});

describe("o que usa a largura e a altura", () => {
  const names = ["L", "H", "largura", "altura"];

  it("linhas do Avançado, contas e regras que as leem", () => {
    expect(
      measureUsage({
        names,
        lines: [
          { label: "Avançado L", quantityExpr: "L * 2", conditions: [] },
          { label: "Fabrico", quantityExpr: "2", conditions: [] },
          {
            label: "Reforço",
            quantityExpr: "1",
            conditions: [{ option: "largura", op: "gt", value: 4000 }],
          },
          { label: "Partida", quantityExpr: "L *", conditions: [] },
        ],
        variables: [
          { name: "AREA", expr: "L * H / 1000000" },
          { name: "n", expr: "3" },
        ],
        rules: [
          {
            conditions: [{ option: "cor", op: "eq", value: "preto" }],
            effect: { type: "hide", option: "motor" },
          },
          {
            conditions: [{ option: "altura", op: "gt", value: 2000 }],
            effect: { type: "require", option: "motor" },
          },
        ],
      }),
    ).toEqual([
      "a linha «Avançado L»",
      "a linha «Reforço»",
      "a linha «Partida»",
      "a conta AREA",
      "a regra 2",
    ]);
  });

  it("um produto só com linhas «uma vez» pode deixar de as levar", () => {
    expect(
      measureUsage({
        names,
        lines: [{ label: "Fabrico", quantityExpr: "2", conditions: [] }],
        variables: [],
        rules: [],
      }),
    ).toEqual([]);
  });
});
