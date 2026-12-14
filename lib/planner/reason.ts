import type { Reason, ScoredDish } from "./types";

const GOAL_WORDS: Record<string, string> = {
  more_protein: "protein",
  toddler: "the little one",
};

function names(list: string[]): string {
  if (list.length <= 1) return list[0] ?? "";
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

function sentence(r: Reason): string | null {
  switch (r.kind) {
    case "love":
      return "You said you love it.";
    case "in_pantry":
      return `${r.item[0].toUpperCase()}${r.item.slice(1)} is already at home.`;
    case "weather":
      return r.weather === "rain"
        ? "Rain is likely tomorrow evening, so something warm."
        : r.weather === "hot"
          ? "It'll be hot tomorrow, so something light."
          : r.weather === "cold"
            ? "A cold evening, so something warming."
            : null;
    case "mood":
      return null; // the person picked the mood; no need to say it back
    case "goal":
      // Weight and salt goals are never tied to a name on screen.
      if (r.goal === "lose_weight" || r.goal === "low_salt") return "A lighter dinner.";
      return `Good for ${GOAL_WORDS[r.goal] ?? "the family"} (${names(r.names)}).`;
    case "variety":
      return "A change from yesterday.";
    case "new_try":
      return "Something new, close to dishes you love.";
    case "okay":
      return null;
  }
}

// One short, true line from the reasons code found (used when the AI is off or fails).
export function reasonText(s: ScoredDish): string {
  const order: Reason["kind"][] = ["in_pantry", "love", "weather", "goal", "new_try", "variety"];
  const lines = [...s.reasons]
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
    .map(sentence)
    .filter((x): x is string => Boolean(x))
    .slice(0, 2);
  return lines.join(" ") || "Not had this week, and fits your family's rules.";
}

// Plain facts for the AI prompt: only these may appear in its reason.
export function reasonFacts(s: ScoredDish): string[] {
  return s.reasons.map(sentence).filter((x): x is string => Boolean(x));
}
