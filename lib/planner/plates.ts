import { eggAllowed } from "./filter";
import type { PlanContext, PlannerDish } from "./types";

export const ROTI_PER_GUEST = 2;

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
          notes.push("One less roti, extra salad or sabzi");
        } else notes.push("Half the rice, extra salad or sabzi");
        break;
      case "more_protein":
        notes.push(egg ? "Add a katori of curd, or an egg" : "Add a katori of curd or extra dal");
        break;
      case "toddler":
        notes.push(
          spicy
            ? "No chilli, soft. Take their portion out before the tadka"
            : "Soft, no chilli. Take their portion out before the tadka",
        );
        break;
      case "low_salt":
        notes.push("Less salt in their portion");
        break;
      case "low_sugar":
        notes.push("No sweet add-ons");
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
