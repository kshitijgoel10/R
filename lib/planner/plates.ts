import { eggAllowed } from "./filter";
import type { PlanContext, PlannerDish } from "./types";

export const ROTI_PER_GUEST = 2;

// Plate notes in English (app) and Hindi (cook's message). Stored in English with
// the plan; the cook's message maps them back with plateNoteHi().
export const PLATE_NOTES = {
  lessRoti: { en: "One less roti, extra salad or sabzi", hi: "एक रोटी कम, सलाद या सब्ज़ी ज़्यादा" },
  lessRice: { en: "Half the rice, extra salad or sabzi", hi: "आधा चावल, सलाद या सब्ज़ी ज़्यादा" },
  curdOrEgg: { en: "Add a katori of curd, or an egg", hi: "एक कटोरी दही या एक अंडा" },
  curdOrDal: { en: "Add a katori of curd or extra dal", hi: "एक कटोरी दही या थोड़ी ज़्यादा दाल" },
  toddlerSpicy: {
    en: "No chilli, soft. Take their portion out before the tadka",
    hi: "मिर्च नहीं, नरम। तड़के से पहले उनका हिस्सा निकाल लें",
  },
  toddler: {
    en: "Soft, no chilli. Take their portion out before the tadka",
    hi: "नरम, मिर्च नहीं। तड़के से पहले उनका हिस्सा निकाल लें",
  },
  lowSalt: { en: "Less salt in their portion", hi: "उनके हिस्से में नमक कम" },
  lowSugar: { en: "No sweet add-ons", hi: "मीठा नहीं" },
} as const;

export function plateNoteHi(en: string): string | null {
  return Object.values(PLATE_NOTES).find((n) => n.en === en)?.hi ?? null;
}

export type Plate = { memberId: string; name: string; roti: number | null; notes: string[] };
export type Plates = { rotiTotal: number; plates: Plate[] };

// Per-person plates and the roti count (docs/PLANNER.md §3). Counts, not grams.
// People who usually eat out, or are out that day, get no plate.
export function makePlates(
  dish: Pick<PlannerDish, "has_roti" | "tags">,
  ctx: Pick<PlanContext, "members" | "peopleOut" | "guests" | "rules" | "weekday">,
): Plates {
  const eating = ctx.members.filter((m) => m.eats_dinner_at_home && !ctx.peopleOut.includes(m.id));
  const egg = eggAllowed(ctx);
  const spicy = dish.tags.includes("spicy");

  const plates = eating.map((m): Plate => {
    let roti: number | null = dish.has_roti ? m.default_roti : null;
    const notes: string[] = [];
    switch (m.goal) {
      case "lose_weight":
        if (roti !== null && roti > 0) {
          roti -= 1;
          notes.push(PLATE_NOTES.lessRoti.en);
        } else notes.push(PLATE_NOTES.lessRice.en);
        break;
      case "more_protein":
        notes.push(egg ? PLATE_NOTES.curdOrEgg.en : PLATE_NOTES.curdOrDal.en);
        break;
      case "toddler":
        notes.push(
          spicy ? PLATE_NOTES.toddlerSpicy.en : PLATE_NOTES.toddler.en,
        );
        break;
      case "low_salt":
        notes.push(PLATE_NOTES.lowSalt.en);
        break;
      case "low_sugar":
        notes.push(PLATE_NOTES.lowSugar.en);
        break;
      case "none":
        break;
    }
    return { memberId: m.id, name: m.name, roti, notes };
  });

  // Roti total = each eating member's count (after goal tweaks) + 2 per guest,
  // only when the dish is eaten with roti.
  const rotiTotal = dish.has_roti
    ? plates.reduce((s, p) => s + (p.roti ?? 0), 0) + ctx.guests * ROTI_PER_GUEST
    : 0;
  return { rotiTotal, plates };
}
