import { describe, expect, it } from "vitest";
import { costHistory, formatChange, overallChange, withCurrentCost } from "@/lib/cost-history";

const at = (day: number) => new Date(Date.UTC(2026, 10, day));
const rows = [
  { cost: "10.5000", observedAt: at(10) },
  { cost: "10.0000", observedAt: at(1) },
  { cost: "10.2900", observedAt: at(20) },
];

describe("costHistory", () => {
  it("do mais recente para o mais antigo, com a variação face ao anterior", () => {
    const history = costHistory(rows);
    expect(history.map((entry) => entry.cost)).toEqual(["10.2900", "10.5000", "10.0000"]);
    expect(history[0]!.changePercent).toBeCloseTo(-2);
    expect(history[1]!.changePercent).toBeCloseTo(5);
    expect(history[2]!.changePercent).toBeNull();
  });

  it("anterior a zero não dá variação", () => {
    const history = costHistory([
      { cost: "0", observedAt: at(1) },
      { cost: "3", observedAt: at(2) },
    ]);
    expect(history[0]!.changePercent).toBeNull();
  });
});

describe("formatChange", () => {
  it("sinal, vírgula e uma casa", () => {
    expect(formatChange(5)).toBe("+5,0 %");
    expect(formatChange(-2.04)).toBe("−2,0 %");
    expect(formatChange(0.01)).toBeNull();
    expect(formatChange(null)).toBeNull();
  });
});

it("overallChange: do primeiro ao último custo", () => {
  expect(overallChange(rows)).toBeCloseTo(2.9);
  expect(overallChange([rows[0]!])).toBeNull();
});

describe("withCurrentCost", () => {
  it("junta o custo atual quando o histórico não acaba nele", () => {
    const current = { cost: "3.2000", observedAt: at(25) };
    expect(withCurrentCost(rows, current)).toHaveLength(4);
    expect(withCurrentCost([], current)).toEqual([current]);
  });

  it("não repete quando o mais recente já é o custo atual", () => {
    expect(withCurrentCost(rows, { cost: "10.29", observedAt: at(20) })).toHaveLength(3);
  });
});
