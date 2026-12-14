import { describe, expect, it } from "vitest";
import { KNOWN_INGREDIENTS, normalizeIngredient } from "@/lib/planner/ingredients";
import { toBuyFor } from "@/lib/jobs/tick";
import type { PlanData } from "@/lib/planner/service";
import { SEED_DISHES as DISHES } from "@/lib/dishes/seed-data";

describe("what the cook types → catalogue ingredients", () => {
  it("maps Hindi, Hinglish and plurals", () => {
    expect(normalizeIngredient("दही")).toBe("curd");
    expect(normalizeIngredient(" Tamatar ")).toBe("tomato");
    expect(normalizeIngredient("Tomatoes")).toBe("tomato");
    expect(normalizeIngredient("प्याज़")).toBe("onion");
    expect(normalizeIngredient("arhar dal")).toBe("toor dal");
    expect(normalizeIngredient("haldi")).toBe("haldi");
  });

  it("covers every ingredient in the dish catalogue", () => {
    const used = new Set(DISHES.flatMap((d) => d.ingredients));
    for (const i of used) expect(KNOWN_INGREDIENTS).toContain(i);
  });
});

describe("the 9 PM 'to buy' line", () => {
  const data = {
    dishes: [{ id: "d", ingredients: ["curd", "rice"] }],
    pantryOut: ["curd"],
  } as unknown as PlanData;

  it("lists the shopping list and missing ingredients once each", () => {
    expect(toBuyFor(data, "d", ["दही", "टमाटर"])).toEqual(["दही", "टमाटर"]);
    expect(toBuyFor(data, "d", [])).toEqual(["curd"]);
  });
});
