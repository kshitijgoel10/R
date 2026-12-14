import { z } from "zod";
import { normalizeIndianMobile } from "@/lib/phone";

// The goals offered on the Essentials screen (DATA_MODEL.md). The database
// enum also has low_sugar; it is accepted but not offered yet.
export const GOALS_SHOWN = ["none", "lose_weight", "more_protein", "low_salt", "toddler"] as const;
export const GOALS = [...GOALS_SHOWN, "low_sugar"] as const;
export type Goal = (typeof GOALS)[number];

export const COOKING_MODES = ["cook", "self", "mix"] as const;
export type CookingMode = (typeof COOKING_MODES)[number];

// Weekdays as stored in the database: 0 = Sunday .. 6 = Saturday.
// Shown Monday first, as most Indian calendars do.
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6] as const;

export const MAX_ROTI = 10;
export const DEFAULT_ROTI = 2;
export const DEFAULT_ARRIVAL = "19:00";

const weekday = z.int().min(0).max(6);
const days = z
  .array(weekday)
  .max(7)
  .transform((d) => [...new Set(d)].sort((a, b) => a - b));

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "errorArrival");

const phone = z.string().transform((value, ctx) => {
  const e164 = normalizeIndianMobile(value);
  if (!e164) {
    ctx.addIssue({ code: "custom", message: "errorPhone" });
    return z.NEVER;
  }
  return e164;
});

export const memberSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, "errorName").max(40, "errorName"),
  goal: z.enum(GOALS),
  roti: z.int().min(0).max(MAX_ROTI),
  atHome: z.boolean(),
});

const cookFields = {
  name: z.string().trim().min(1, "errorCookName").max(40, "errorCookName"),
  phone,
  arrival: time,
};

export const cookingSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("self") }),
  z.object({ mode: z.literal("cook"), ...cookFields }),
  z.object({ mode: z.literal("mix"), ...cookFields, days: days.refine((d) => d.length > 0, "errorDays") }),
]);

export const essentialsSchema = z.object({
  pinCode: z
    .string()
    .trim()
    .refine((s) => s === "" || /^[1-9]\d{5}$/.test(s), "errorPin"),
  members: z.array(memberSchema).min(1, "errorPeople").max(12),
  cooking: cookingSchema,
  eatsEgg: z.boolean(),
  noEggDays: days,
});

// What the form holds: everything as typed, before validation.
export type EssentialsInput = z.input<typeof essentialsSchema>;
export type Essentials = z.output<typeof essentialsSchema>;
export type MemberInput = z.input<typeof memberSchema>;

export type ErrorKey =
  | "errorName"
  | "errorPeople"
  | "errorCookName"
  | "errorPhone"
  | "errorArrival"
  | "errorDays"
  | "errorPin";

const ERROR_KEYS = new Set<string>([
  "errorName",
  "errorPeople",
  "errorCookName",
  "errorPhone",
  "errorArrival",
  "errorDays",
  "errorPin",
]);

// Field errors keyed by path ("members.0.name", "cooking.phone", "pinCode"),
// each a message key from messages/*.json.
export type FieldErrors = Record<string, ErrorKey>;

export function validateEssentials(
  input: unknown,
): { ok: true; data: Essentials } | { ok: false; errors: FieldErrors } {
  const parsed = essentialsSchema.safeParse(input);
  if (parsed.success) return { ok: true, data: parsed.data };
  const errors: FieldErrors = {};
  for (const issue of parsed.error.issues) {
    const path = issue.path.join(".");
    if (path in errors) continue;
    // Anything without a friendly message (a tampered request) gets a generic one
    // on the nearest field we know how to show.
    errors[path] = (ERROR_KEYS.has(issue.message) ? issue.message : "errorName") as ErrorKey;
  }
  return { ok: false, errors };
}

// Roti on a normal night: everyone who eats dinner at home, with their usual count.
// The planner adds guests and takes out people eating out for a given date.
export function usualRotiPerNight(members: Pick<MemberInput, "roti" | "atHome">[]): number {
  return members.reduce((sum, m) => (m.atHome ? sum + m.roti : sum), 0);
}

// --- Database rows -----------------------------------------------------------

export type MemberRow = {
  id: string;
  household_id: string;
  name: string;
  role: "adult" | "child" | "elder";
  age_band: string | null;
  goal: Goal;
  default_roti: number;
  eats_dinner_at_home: boolean;
  sort_order: number;
};

// The screen asks only for name, goal and roti. A toddler goal makes the person
// a child (age band toddler); otherwise an existing role is kept, and new
// people are adults.
export function toMemberRow(
  m: Essentials["members"][number] & { id: string },
  index: number,
  householdId: string,
  existing?: Pick<MemberRow, "role" | "age_band">,
): MemberRow {
  const toddler = m.goal === "toddler";
  const wasToddler = existing?.age_band === "toddler";
  return {
    id: m.id,
    household_id: householdId,
    name: m.name,
    role: toddler ? "child" : wasToddler ? "child" : (existing?.role ?? "adult"),
    age_band: toddler ? "toddler" : wasToddler ? "child" : (existing?.age_band ?? null),
    goal: m.goal,
    default_roti: m.roti,
    eats_dinner_at_home: m.atHome,
    sort_order: index,
  };
}

export type CookRowFields = {
  name: string;
  whatsapp_phone: string;
  arrival_time: string;
  days_off: number[];
};

// "A cook" = she comes every day. "A mix" = she comes on the days picked and
// the family cooks on the rest, stored as days_off.
export function toCookFields(cooking: Essentials["cooking"]): CookRowFields | null {
  if (cooking.mode === "self") return null;
  const daysOff =
    cooking.mode === "mix" ? ALL_DAYS.filter((d) => !cooking.days.includes(d)) : [];
  return {
    name: cooking.name,
    whatsapp_phone: cooking.phone,
    arrival_time: cooking.arrival,
    days_off: daysOff,
  };
}

export type FoodRuleFields = { diet: "veg" | "veg_egg"; no_egg_weekdays: number[] };

export function toFoodRuleFields(e: Pick<Essentials, "eatsEgg" | "noEggDays">): FoodRuleFields {
  return e.eatsEgg
    ? { diet: "veg_egg", no_egg_weekdays: e.noEggDays }
    : { diet: "veg", no_egg_weekdays: [] };
}

// --- Loading saved answers back into the form ---------------------------------

export type CookingForm = {
  mode: CookingMode;
  name: string;
  phone: string;
  arrival: string;
  days: number[];
};

export type EssentialsForm = {
  pinCode: string;
  members: MemberInput[];
  cooking: CookingForm;
  eatsEgg: boolean;
  noEggDays: number[];
};

export function blankMember(): MemberInput {
  return { name: "", goal: "none", roti: DEFAULT_ROTI, atHome: true };
}

export function formFromRows(rows: {
  pinCode: string | null;
  members: Pick<MemberRow, "id" | "name" | "goal" | "default_roti" | "eats_dinner_at_home">[];
  cook: { name: string; whatsapp_phone: string; arrival_time: string; days_off: number[] } | null;
  rules: { diet: string; no_egg_weekdays: number[] } | null;
}): EssentialsForm {
  const cook = rows.cook;
  const daysOn = cook ? ALL_DAYS.filter((d) => !cook.days_off.includes(d)) : [...ALL_DAYS];
  return {
    pinCode: rows.pinCode ?? "",
    members:
      rows.members.length > 0
        ? rows.members.map((m) => ({
            id: m.id,
            name: m.name,
            goal: m.goal,
            roti: m.default_roti,
            atHome: m.eats_dinner_at_home,
          }))
        : [blankMember()],
    cooking: cook
      ? {
          mode: cook.days_off.length > 0 ? "mix" : "cook",
          name: cook.name,
          phone: displayPhone(cook.whatsapp_phone),
          arrival: cook.arrival_time.slice(0, 5),
          days: daysOn,
        }
      : { mode: "cook", name: "", phone: "", arrival: DEFAULT_ARRIVAL, days: [...ALL_DAYS] },
    eatsEgg: rows.rules ? rows.rules.diet !== "veg" : false,
    noEggDays: rows.rules?.no_egg_weekdays ?? [],
  };
}

// "+919876543210" -> "98765 43210" for the input box (the +91 is shown beside it).
function displayPhone(e164: string): string {
  const m = /^\+?91(\d{5})(\d{5})$/.exec(e164);
  return m ? `${m[1]} ${m[2]}` : e164;
}

// The form keeps every cook field whatever the mode, so switching back and
// forth doesn't lose what was typed. This builds what gets validated and saved.
export function inputFromForm(form: EssentialsForm): EssentialsInput {
  const { mode, name, phone, arrival, days } = form.cooking;
  const cooking: EssentialsInput["cooking"] =
    mode === "self"
      ? { mode }
      : mode === "cook"
        ? { mode, name, phone, arrival }
        : { mode, name, phone, arrival, days };
  return {
    pinCode: form.pinCode,
    members: form.members,
    cooking,
    eatsEgg: form.eatsEgg,
    noEggDays: form.eatsEgg ? form.noEggDays : [],
  };
}
