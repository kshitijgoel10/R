import { describe, expect, it } from "vitest";
import {
  type EssentialsForm,
  blankMember,
  formFromRows,
  inputFromForm,
  toCookFields,
  toFoodRuleFields,
  toMemberRow,
  usualRotiPerNight,
  validateEssentials,
} from "@/lib/setup/essentials";

const ID = "0b9a4c4e-8a63-4c55-9a3e-6a3f1c1b2d3e";
const HOUSEHOLD = "5d1f0b7e-2c43-4b8e-9d21-7a6c3e9f0a11";

function form(over: Partial<EssentialsForm> = {}): EssentialsForm {
  return {
    pinCode: "201301",
    members: [
      { name: "Kshitij", goal: "more_protein", roti: 3, atHome: true },
      { name: "Anu", goal: "lose_weight", roti: 2, atHome: true },
      { name: "Mishti", goal: "toddler", roti: 1, atHome: true },
    ],
    cooking: { mode: "cook", name: "Sunita", phone: "98765 43210", arrival: "18:30", days: [] },
    eatsEgg: true,
    noEggDays: [2, 4],
    ...over,
  };
}

describe("validateEssentials", () => {
  it("accepts a typical family and normalises the cook's number", () => {
    const r = validateEssentials(inputFromForm(form()));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.cooking).toEqual({ mode: "cook", name: "Sunita", phone: "+919876543210", arrival: "18:30" });
    expect(r.data.noEggDays).toEqual([2, 4]);
  });

  it("needs at least one person, each with a name", () => {
    const none = validateEssentials(inputFromForm(form({ members: [] })));
    expect(none).toEqual({ ok: false, errors: { members: "errorPeople" } });

    const blank = validateEssentials(inputFromForm(form({ members: [blankMember()] })));
    expect(blank).toEqual({ ok: false, errors: { "members.0.name": "errorName" } });
  });

  it("keeps roti between 0 and 10", () => {
    const r = validateEssentials(
      inputFromForm(form({ members: [{ name: "A", goal: "none", roti: 11, atHome: true }] })),
    );
    expect(r.ok).toBe(false);
  });

  it("checks the cook's name, number and time unless we cook ourselves", () => {
    const bad = validateEssentials(
      inputFromForm(form({ cooking: { mode: "cook", name: " ", phone: "12345", arrival: "25:00", days: [] } })),
    );
    expect(bad).toEqual({
      ok: false,
      errors: { "cooking.name": "errorCookName", "cooking.phone": "errorPhone", "cooking.arrival": "errorArrival" },
    });

    const self = validateEssentials(
      inputFromForm(form({ cooking: { mode: "self", name: "", phone: "", arrival: "", days: [] } })),
    );
    expect(self.ok).toBe(true);
  });

  it("needs at least one cook day for a mix", () => {
    const r = validateEssentials(
      inputFromForm(form({ cooking: { mode: "mix", name: "Sunita", phone: "9876543210", arrival: "19:00", days: [] } })),
    );
    expect(r).toEqual({ ok: false, errors: { "cooking.days": "errorDays" } });
  });

  it("accepts an empty PIN code but not a malformed one", () => {
    expect(validateEssentials(inputFromForm(form({ pinCode: "" }))).ok).toBe(true);
    expect(validateEssentials(inputFromForm(form({ pinCode: "01234" })))).toEqual({
      ok: false,
      errors: { pinCode: "errorPin" },
    });
  });

  it("rejects tampered input", () => {
    expect(validateEssentials({}).ok).toBe(false);
    expect(validateEssentials(null).ok).toBe(false);
    const r = validateEssentials({ ...inputFromForm(form()), noEggDays: [9] });
    expect(r.ok).toBe(false);
  });
});

describe("roti", () => {
  it("adds up the usual count of everyone eating at home", () => {
    expect(usualRotiPerNight(form().members)).toBe(6);
  });

  it("leaves out people who usually eat elsewhere", () => {
    const members = [
      { roti: 3, atHome: true },
      { roti: 4, atHome: false },
    ];
    expect(usualRotiPerNight(members)).toBe(3);
  });
});

describe("egg days", () => {
  it("no egg at all means a veg household with no egg days stored", () => {
    expect(toFoodRuleFields({ eatsEgg: false, noEggDays: [1, 2] })).toEqual({ diet: "veg", no_egg_weekdays: [] });
  });

  it("egg on some days stores the no-egg weekdays", () => {
    expect(toFoodRuleFields({ eatsEgg: true, noEggDays: [2, 4, 6] })).toEqual({
      diet: "veg_egg",
      no_egg_weekdays: [2, 4, 6],
    });
  });

  it("drops no-egg days from the form when egg is off", () => {
    expect(inputFromForm(form({ eatsEgg: false })).noEggDays).toEqual([]);
  });

  it("de-duplicates and sorts days", () => {
    const r = validateEssentials({ ...inputFromForm(form()), noEggDays: [6, 2, 2] });
    expect(r.ok && r.data.noEggDays).toEqual([2, 6]);
  });
});

describe("toddler mode", () => {
  it("makes a toddler a child with the toddler age band", () => {
    const row = toMemberRow({ id: ID, name: "Mishti", goal: "toddler", roti: 1, atHome: true }, 2, HOUSEHOLD);
    expect(row).toMatchObject({ role: "child", age_band: "toddler", goal: "toddler", sort_order: 2 });
  });

  it("keeps an existing elder an elder", () => {
    const row = toMemberRow({ id: ID, name: "Dadi", goal: "low_salt", roti: 2, atHome: true }, 0, HOUSEHOLD, {
      role: "elder",
      age_band: "elder",
    });
    expect(row).toMatchObject({ role: "elder", age_band: "elder" });
  });

  it("a toddler who grows out of toddler mode stays a child", () => {
    const row = toMemberRow({ id: ID, name: "Mishti", goal: "none", roti: 2, atHome: true }, 0, HOUSEHOLD, {
      role: "child",
      age_band: "toddler",
    });
    expect(row).toMatchObject({ role: "child", age_band: "child" });
  });

  it("new people are adults", () => {
    const row = toMemberRow({ id: ID, name: "Anu", goal: "none", roti: 2, atHome: false }, 0, HOUSEHOLD);
    expect(row).toMatchObject({ role: "adult", age_band: null, eats_dinner_at_home: false });
  });
});

describe("who cooks", () => {
  it("we cook ourselves: no cook row", () => {
    expect(toCookFields({ mode: "self" })).toBeNull();
  });

  it("a cook comes every day", () => {
    expect(toCookFields({ mode: "cook", name: "Sunita", phone: "+919876543210", arrival: "18:30" })).toEqual({
      name: "Sunita",
      whatsapp_phone: "+919876543210",
      arrival_time: "18:30",
      days_off: [],
    });
  });

  it("a mix stores the days she doesn't come", () => {
    const f = toCookFields({ mode: "mix", name: "Sunita", phone: "+919876543210", arrival: "18:30", days: [1, 2, 3, 4, 5] });
    expect(f?.days_off).toEqual([0, 6]);
  });

  it("loads saved rows back into the same form", () => {
    const loaded = formFromRows({
      pinCode: "201301",
      members: [{ id: ID, name: "Anu", goal: "lose_weight", default_roti: 2, eats_dinner_at_home: true }],
      cook: { name: "Sunita", whatsapp_phone: "+919876543210", arrival_time: "18:30:00", days_off: [0, 6] },
      rules: { diet: "veg_egg", no_egg_weekdays: [2] },
    });
    expect(loaded.cooking).toEqual({ mode: "mix", name: "Sunita", phone: "98765 43210", arrival: "18:30", days: [1, 2, 3, 4, 5] });
    expect(loaded.members).toEqual([{ id: ID, name: "Anu", goal: "lose_weight", roti: 2, atHome: true }]);
    expect(loaded.eatsEgg).toBe(true);
    expect(validateEssentials(inputFromForm(loaded)).ok).toBe(true);
  });

  it("a new household starts with one blank person, a cook at 7 PM and no egg", () => {
    const loaded = formFromRows({ pinCode: null, members: [], cook: null, rules: { diet: "veg", no_egg_weekdays: [] } });
    expect(loaded.members).toEqual([blankMember()]);
    expect(loaded.cooking.mode).toBe("cook");
    expect(loaded.cooking.arrival).toBe("19:00");
    expect(loaded.eatsEgg).toBe(false);
  });
});
