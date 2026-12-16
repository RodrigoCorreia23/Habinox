import { describe, expect, it } from "vitest";
import { MAX_PRODUCT_PHOTOS, movePhoto, photoLimitProblem } from "@/lib/product-photos";

const ids = ["a", "b", "c", "d"];

describe("movePhoto", () => {
  it("sobe e desce trocando com a vizinha", () => {
    expect(movePhoto(ids, "c", "up")).toEqual(["a", "c", "b", "d"]);
    expect(movePhoto(ids, "b", "down")).toEqual(["a", "c", "b", "d"]);
  });

  it("passa a principal (primeira)", () => {
    expect(movePhoto(ids, "d", "first")).toEqual(["d", "a", "b", "c"]);
  });

  it("nos extremos fica igual", () => {
    expect(movePhoto(ids, "a", "up")).toEqual(ids);
    expect(movePhoto(ids, "d", "down")).toEqual(ids);
    expect(movePhoto(ids, "a", "first")).toEqual(ids);
  });

  it("id desconhecido → null", () => {
    expect(movePhoto(ids, "x", "up")).toBeNull();
  });
});

describe("photoLimitProblem", () => {
  it("aceita até ao máximo e recusa acima", () => {
    expect(photoLimitProblem(MAX_PRODUCT_PHOTOS - 1)).toBeNull();
    expect(photoLimitProblem(MAX_PRODUCT_PHOTOS)).toMatch(/até 12 fotografias/);
    expect(photoLimitProblem(10, 3)).not.toBeNull();
  });
});
