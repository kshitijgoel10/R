import { describe, expect, it } from "vitest";
import { SEED_DISHES } from "@/lib/dishes/seed-data";
import {
  TASTE_COUNT,
  TASTE_DISH_NAMES,
  firstUnanswered,
  pickTasteDishes,
  tasteAnswersSchema,
} from "@/lib/setup/taste";

const catalogue = SEED_DISHES.map((d) => ({ name_en: d.nameEn }));

describe("taste dishes", () => {
  it("shows 20 dishes, all from the seeded catalogue", () => {
    expect(TASTE_COUNT).toBe(20);
    const names = new Set(SEED_DISHES.map((d) => d.nameEn));
    for (const name of TASTE_DISH_NAMES) expect(names, name).toContain(name);
    expect(new Set(TASTE_DISH_NAMES).size).toBe(20);
  });

  it("covers every mood the Change sheet offers and roti and rice dinners", () => {
    const picked = SEED_DISHES.filter((d) => (TASTE_DISH_NAMES as readonly string[]).includes(d.nameEn));
    for (const tag of ["light", "spicy", "comfort", "rainy", "kid_friendly", "high_protein"] as const) {
      expect(picked.some((d) => d.tags.includes(tag)), tag).toBe(true);
    }
    expect(picked.some((d) => d.tags.includes("has_roti"))).toBe(true);
    expect(picked.some((d) => !d.tags.includes("has_roti"))).toBe(true);
  });

  it("keeps the named order", () => {
    const picked = pickTasteDishes(catalogue);
    expect(picked.map((d) => d.name_en)).toEqual([...TASTE_DISH_NAMES]);
  });

  it("fills from the rest of the catalogue when a named dish is missing", () => {
    const withoutChole = catalogue.filter((d) => d.name_en !== "Chole");
    const picked = pickTasteDishes(withoutChole);
    expect(picked).toHaveLength(20);
    expect(picked.map((d) => d.name_en)).not.toContain("Chole");
    expect(new Set(picked).size).toBe(20);
  });

  it("returns what there is when the catalogue is small or empty", () => {
    expect(pickTasteDishes([])).toEqual([]);
    expect(pickTasteDishes([{ name_en: "Dal Tadka" }, { name_en: "Upma" }])).toHaveLength(2);
  });
});

describe("firstUnanswered", () => {
  it("resumes at the first dish without an answer", () => {
    expect(firstUnanswered(["a", "b", "c"], {})).toBe(0);
    expect(firstUnanswered(["a", "b", "c"], { a: 1, b: -1 })).toBe(2);
    expect(firstUnanswered(["a", "b", "c"], { a: 1, c: 0 })).toBe(1);
    expect(firstUnanswered(["a", "b"], { a: 0, b: 0 })).toBe(2);
  });
});

describe("taste answers", () => {
  const id = "0b9a4c4e-8a63-4c55-9a3e-6a3f1c1b2d3e";

  it("accepts Never, Okay and Love it", () => {
    expect(tasteAnswersSchema.safeParse([{ dishId: id, score: -1 }, { dishId: id, score: 1 }]).success).toBe(true);
  });

  it("rejects other scores and ids that aren't dish ids", () => {
    expect(tasteAnswersSchema.safeParse([{ dishId: id, score: 2 }]).success).toBe(false);
    expect(tasteAnswersSchema.safeParse([{ dishId: "x", score: 0 }]).success).toBe(false);
  });
});
