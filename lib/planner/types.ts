import type { Goal } from "@/lib/setup/essentials";

export type PlannerDish = {
  id: string;
  name_en: string;
  name_hi: string;
  tags: string[];
  ingredients: string[];
  minutes: number | null;
  approx_protein_g: number | null;
  has_egg: boolean;
  has_roti: boolean;
};

export type PlannerMember = {
  id: string;
  name: string;
  goal: Goal;
  default_roti: number;
  eats_dinner_at_home: boolean;
};

export type FoodRules = {
  diet: "veg" | "veg_egg" | "non_veg";
  no_egg_weekdays: number[];
  dislikes: string[];
  fasting_weekdays: number[];
};

export type WeatherKind = "rain" | "hot" | "cold" | "normal";
export type Weather = { kind: WeatherKind; maxTempC: number | null };

// The moods offered on the Change sheet, and the dish tag each one looks for.
export const MOODS = { lighter: "light", spicy: "spicy", comfort: "comfort", rainy: "rainy" } as const;
export type Mood = keyof typeof MOODS;

export type PlanContext = {
  householdId: string;
  date: string; // YYYY-MM-DD, the day being planned
  weekday: number; // 0 = Sunday .. 6 = Saturday
  rules: FoodRules;
  members: PlannerMember[];
  // -1 Never, 0 Okay, 1 Love it, plus the learned weight (milestone 5).
  taste: Record<string, { score: -1 | 0 | 1; learned: number }>;
  // Dishes planned in the 6 days before `date` (not skipped), newest first.
  recentDishIds: string[];
  yesterdayDishId: string | null;
  // Latest known state of pantry items, lower-case.
  pantryIn: string[];
  pantryOut: string[];
  weather: Weather | null;
  mood: Mood | null;
  // Dishes never to offer in this run (e.g. the current plan when asking for alternatives).
  exclude: string[];
  guests: number;
  peopleOut: string[]; // member ids eating out that day
};

export type Reason =
  | { kind: "love" }
  | { kind: "okay" }
  | { kind: "in_pantry"; item: string }
  | { kind: "weather"; weather: WeatherKind }
  | { kind: "goal"; goal: Goal; names: string[] }
  | { kind: "variety" }
  | { kind: "mood"; mood: Mood }
  | { kind: "new_try" };

export type ScoredDish = { dish: PlannerDish; score: number; reasons: Reason[] };
