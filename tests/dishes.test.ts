import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { dishesSeedSql, toDishRow } from "@/lib/dishes/rows";
import { DISH_TAGS, SEED_DISHES } from "@/lib/dishes/seed-data";

describe("seed dishes", () => {
  it("has 60 dishes with unique names", () => {
    expect(SEED_DISHES).toHaveLength(60);
    expect(new Set(SEED_DISHES.map((d) => d.nameEn.toLowerCase())).size).toBe(60);
    expect(new Set(SEED_DISHES.map((d) => d.nameHi)).size).toBe(60);
  });

  it("writes Hindi names in Devanagari", () => {
    for (const d of SEED_DISHES) expect(d.nameHi, d.nameEn).toMatch(/[ऀ-ॿ]/);
  });

  it("uses only known tags, without repeats", () => {
    for (const d of SEED_DISHES) {
      for (const tag of d.tags) expect(DISH_TAGS, d.nameEn).toContain(tag);
      expect(new Set(d.tags).size, d.nameEn).toBe(d.tags.length);
    }
  });

  it("is vegetarian with no egg dishes", () => {
    for (const d of SEED_DISHES) expect(toDishRow(d).has_egg, d.nameEn).toBe(false);
  });

  it("has sensible numbers and ingredients", () => {
    for (const d of SEED_DISHES) {
      expect(d.minutes, d.nameEn).toBeGreaterThanOrEqual(10);
      expect(d.minutes, d.nameEn).toBeLessThanOrEqual(120);
      expect(d.approxProteinG, d.nameEn).toBeGreaterThanOrEqual(0);
      expect(d.approxProteinG, d.nameEn).toBeLessThanOrEqual(30);
      expect(d.ingredients.length, d.nameEn).toBeGreaterThan(0);
    }
  });

  it("tags high_protein only on dishes with about 9 g or more", () => {
    for (const d of SEED_DISHES) {
      if (d.tags.includes("high_protein")) expect(d.approxProteinG, d.nameEn).toBeGreaterThanOrEqual(9);
    }
  });

  it("covers every mood the Change sheet offers", () => {
    for (const tag of ["light", "spicy", "comfort", "rainy"] as const) {
      expect(SEED_DISHES.filter((d) => d.tags.includes(tag)).length, tag).toBeGreaterThanOrEqual(5);
    }
  });

  it("derives has_roti from the tag", () => {
    const dal = toDishRow(SEED_DISHES.find((d) => d.nameEn === "Dal Tadka")!);
    const pulao = toDishRow(SEED_DISHES.find((d) => d.nameEn === "Veg Pulao")!);
    expect(dal.has_roti).toBe(true);
    expect(pulao.has_roti).toBe(false);
  });

  it("matches the committed supabase/seed.sql (run `npm run seed:sql` if this fails)", () => {
    const committed = readFileSync(join(__dirname, "..", "supabase", "seed.sql"), "utf8");
    expect(committed).toBe(dishesSeedSql(SEED_DISHES));
  });

  it("escapes quotes in SQL", () => {
    const sql = dishesSeedSql([
      { nameEn: "Ma'a Dal", nameHi: "माँ दाल", tags: [], ingredients: [], minutes: 10, approxProteinG: 1 },
    ]);
    expect(sql).toContain("'Ma''a Dal'");
    expect(sql).toContain("array[]::text[]");
  });
});
