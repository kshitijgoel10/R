import { describe, expect, it } from "vitest";
import { SEED_DISHES } from "@/lib/dishes/seed-data";
import { toDishRow } from "@/lib/dishes/rows";
import { eggAllowed, whyNot } from "@/lib/planner/filter";
import { makePlates } from "@/lib/planner/plates";
import { reasonText } from "@/lib/planner/reason";
import { rankDishes, scoreDish } from "@/lib/planner/score";
import type { PlanContext, PlannerDish, PlannerMember } from "@/lib/planner/types";

const catalogue: PlannerDish[] = SEED_DISHES.map((d, i) => ({ id: `d${i}`, ...toDishRow(d) }));
const byName = (n: string) => catalogue.find((d) => d.name_en === n)!;
const eggCurry: PlannerDish = {
  id: "egg1", name_en: "Egg Curry", name_hi: "अंडा करी", tags: ["has_egg", "has_roti", "high_protein"],
  ingredients: ["egg", "onion", "tomato"], minutes: 30, approx_protein_g: 14, has_egg: true, has_roti: true,
};

const members: PlannerMember[] = [
  { id: "m1", name: "Kshitij", goal: "more_protein", default_roti: 3, eats_dinner_at_home: true },
  { id: "m2", name: "Anu", goal: "lose_weight", default_roti: 2, eats_dinner_at_home: true },
  { id: "m3", name: "Mishti", goal: "toddler", default_roti: 1, eats_dinner_at_home: true },
  { id: "m4", name: "Rohan", goal: "none", default_roti: 4, eats_dinner_at_home: false },
];

function ctx(over: Partial<PlanContext> = {}): PlanContext {
  return {
    householdId: "h1",
    date: "2026-12-15",
    weekday: 2, // Tuesday
    rules: { diet: "veg_egg", no_egg_weekdays: [2], dislikes: [], fasting_weekdays: [] },
    members,
    taste: {},
    recentDishIds: [],
    yesterdayDishId: null,
    pantryIn: [],
    pantryOut: [],
    weather: null,
    mood: null,
    exclude: [],
    guests: 0,
    peopleOut: [],
    ...over,
  };
}

describe("egg days", () => {
  it("no egg on a no-egg weekday", () => {
    expect(eggAllowed(ctx())).toBe(false);
    expect(whyNot(eggCurry, ctx())).toBe("egg");
  });
  it("egg on other days for an egg household", () => {
    expect(whyNot(eggCurry, ctx({ weekday: 3 }))).toBeNull();
  });
  it("never egg in a veg household", () => {
    const veg = ctx({ weekday: 3, rules: { diet: "veg", no_egg_weekdays: [], dislikes: [], fasting_weekdays: [] } });
    expect(whyNot(eggCurry, veg)).toBe("egg");
  });
  it("never plans an egg dish on a no-egg day, even when it's the best scored", () => {
    const top = rankDishes([...catalogue, eggCurry], ctx({ taste: { egg1: { score: 1, learned: 5 } } }), 3);
    expect(top.map((s) => s.dish.id)).not.toContain("egg1");
  });
});

describe("other hard rules", () => {
  it("drops dishes planned in the last 6 days", () => {
    const dal = byName("Dal Tadka");
    expect(whyNot(dal, ctx({ recentDishIds: [dal.id] }))).toBe("repeat");
  });
  it("drops Never dishes", () => {
    const dal = byName("Dal Tadka");
    expect(whyNot(dal, ctx({ taste: { [dal.id]: { score: -1, learned: 0 } } }))).toBe("never");
  });
  it("drops dislikes by ingredient or name", () => {
    const rules = { diet: "veg" as const, no_egg_weekdays: [], dislikes: ["Baingan", "lauki"], fasting_weekdays: [] };
    expect(whyNot(byName("Baingan Bharta"), ctx({ rules }))).toBe("dislike");
    expect(whyNot(byName("Lauki Chana Dal"), ctx({ rules }))).toBe("dislike");
    expect(whyNot(byName("Dal Tadka"), ctx({ rules }))).toBeNull();
  });
  it("on a fasting day only fasting food is allowed", () => {
    const rules = { diet: "veg" as const, no_egg_weekdays: [], dislikes: [], fasting_weekdays: [2] };
    expect(whyNot(byName("Dal Tadka"), ctx({ rules }))).toBe("fasting");
  });
});

describe("scoring", () => {
  it("prefers loved dishes and explains why", () => {
    const palak = byName("Palak Paneer");
    const [top] = rankDishes(catalogue, ctx({ taste: { [palak.id]: { score: 1, learned: 0 } } }));
    expect(top.dish.name_en).toBe("Palak Paneer");
    expect(reasonText(top)).toContain("You said you love it.");
  });

  it("puts food already at home first", () => {
    const [top] = rankDishes(catalogue, ctx({ pantryIn: ["paneer"] }));
    expect(top.dish.ingredients).toContain("paneer");
    expect(reasonText(top)).toMatch(/^Paneer is already at home\./);
  });

  it("drops a dish back when something it needs has run out", () => {
    const curdRice = byName("Curd Rice");
    const loved = { taste: { [curdRice.id]: { score: 1 as const, learned: 0 } } };
    expect(scoreDish(curdRice, ctx({ ...loved, pantryOut: ["curd"] })).score).toBe(
      scoreDish(curdRice, ctx(loved)).score - 2,
    );
  });

  it("leans warm and comforting when rain is likely", () => {
    const top = rankDishes(catalogue, ctx({ weather: { kind: "rain", maxTempC: 26 } }));
    for (const s of top) expect(s.dish.tags.some((t) => t === "rainy" || t === "comfort")).toBe(true);
  });

  it("a mood narrows the options to dishes with that tag", () => {
    const top = rankDishes(catalogue, ctx({ mood: "lighter" }));
    expect(top).toHaveLength(3);
    for (const s of top) expect(s.dish.tags).toContain("light");
  });

  it("never names the person when the reason is about weight", () => {
    const [top] = rankDishes(catalogue, ctx({ mood: "lighter" }));
    expect(reasonText(top)).not.toMatch(/Anu/);
  });

  it("is the same every time for the same inputs", () => {
    const a = rankDishes(catalogue, ctx()).map((s) => s.dish.id);
    const b = rankDishes(catalogue, ctx()).map((s) => s.dish.id);
    expect(a).toEqual(b);
  });

  it("rewards a change of type from yesterday", () => {
    const yesterday = byName("Palak Paneer");
    const c = ctx({ yesterdayDishId: yesterday.id });
    const dal = scoreDish(byName("Dal Tadka"), c, catalogue);
    const paneer = scoreDish(byName("Matar Paneer"), c, catalogue);
    expect(dal.reasons).toContainEqual({ kind: "variety" });
    expect(paneer.reasons).not.toContainEqual({ kind: "variety" });
  });

  it("leaves out excluded dishes (the current plan when showing alternatives)", () => {
    const first = rankDishes(catalogue, ctx())[0].dish.id;
    expect(rankDishes(catalogue, ctx({ exclude: [first] })).map((s) => s.dish.id)).not.toContain(first);
  });
});

describe("roti totals", () => {
  const dal = byName("Dal Tadka");

  it("adds everyone eating at home, after goal tweaks", () => {
    // Kshitij 3 + Anu 2-1 + Mishti 1; Rohan usually eats out.
    expect(makePlates(dal, ctx()).rotiTotal).toBe(5);
  });
  it("adds 2 per guest", () => {
    expect(makePlates(dal, ctx({ guests: 2 })).rotiTotal).toBe(9);
  });
  it("takes out people eating out that day", () => {
    expect(makePlates(dal, ctx({ peopleOut: ["m1"] })).rotiTotal).toBe(2);
  });
  it("is 0 for a rice dinner, with no roti on any plate", () => {
    const p = makePlates(byName("Veg Pulao"), ctx({ guests: 3 }));
    expect(p.rotiTotal).toBe(0);
    for (const plate of p.plates) expect(plate.roti).toBeNull();
  });
});

describe("plates", () => {
  it("toddler: no chilli, soft, portion out before the tadka", () => {
    const mishti = makePlates(byName("Chole"), ctx()).plates.find((p) => p.name === "Mishti")!;
    expect(mishti.notes.join(" ")).toMatch(/No chilli/);
    expect(mishti.notes.join(" ")).toMatch(/before the tadka/);
  });
  it("lose weight: one less roti, extra salad, no numbers", () => {
    const anu = makePlates(byName("Dal Tadka"), ctx()).plates.find((p) => p.name === "Anu")!;
    expect(anu.roti).toBe(1);
    expect(anu.notes[0]).toBe("One less roti, extra salad or sabzi");
  });
  it("protein: egg only on egg days", () => {
    const noEgg = makePlates(byName("Dal Tadka"), ctx()).plates.find((p) => p.name === "Kshitij")!;
    expect(noEgg.notes[0]).not.toMatch(/egg/);
    const eggDay = makePlates(byName("Dal Tadka"), ctx({ weekday: 3 })).plates.find((p) => p.name === "Kshitij")!;
    expect(eggDay.notes[0]).toMatch(/egg/);
  });
  it("no plate for someone who usually eats out", () => {
    expect(makePlates(byName("Dal Tadka"), ctx()).plates.map((p) => p.name)).not.toContain("Rohan");
  });
});
