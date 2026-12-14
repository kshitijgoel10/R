import { describe, expect, it } from "vitest";
import { cookMessage, cookNotes, familyMessage, isStop, parseItems, voiceScript } from "@/lib/jobs/compose";
import { cookMessageDue, cookSendMinutes, datesToLock, familyMessageDue, localClock } from "@/lib/jobs/schedule";
import { PLATE_NOTES, plateNoteHi } from "@/lib/planner/plates";
import type { PlannerDish } from "@/lib/planner/types";
import { parseMetaWebhook, signBody, signatureMatches } from "@/lib/whatsapp/meta-cloud";
import {
  BUTTON_ACTIONS,
  BUTTON_LABELS,
  TEMPLATE_BODIES,
  cleanParam,
  familyDinnerParams,
  parsePayload,
  renderTemplate,
  spokenTime,
} from "@/lib/whatsapp/templates";

const dish: PlannerDish = {
  id: "d1",
  name_en: "Palak Paneer",
  name_hi: "पालक पनीर",
  tags: ["has_roti"],
  ingredients: ["spinach", "paneer"],
  minutes: 40,
  approx_protein_g: 14,
  has_egg: false,
  has_roti: true,
};

const plan = {
  id: "p1",
  dish_id: "d1",
  roti_total: 7,
  reason: "You loved it last week.\nPaneer is at home.",
  per_person_notes: {
    m1: { roti: 3, notes: [] },
    m2: { roti: 1, notes: [PLATE_NOTES.lessRoti.en] },
    m3: { roti: 1, notes: [PLATE_NOTES.toddler.en] },
  },
};
const members = [
  { id: "m1", name: "Kshitij" },
  { id: "m2", name: "Neha" },
  { id: "m3", name: "Chhoti" },
];

// 9 PM IST on 15 Dec 2026 is 15:30 UTC.
const ist = (hhmm: string, date = "2026-12-15") => new Date(`${date}T${hhmm}:00+05:30`);
const times = { family_message_time: "21:00:00", lock_time: "22:00:00" };
const cook = {
  arrival_time: "19:00:00",
  lead_minutes: 180,
  days_off: [0],
  meals: ["dinner"],
  consent_given_at: "2026-12-01T00:00:00Z",
  opted_out_at: null,
};

describe("template parameters", () => {
  it("never sends line breaks, tabs or runs of spaces", () => {
    expect(cleanParam("a\nb\t c     d", "x")).toBe("a b c d");
  });

  it("never sends an empty value", () => {
    expect(cleanParam("  ", "Nothing to buy")).toBe("Nothing to buy");
    expect(cleanParam(null, "x")).toBe("x");
  });

  it("fills the family message with fallbacks for the kitchen and note lines", () => {
    const p = familyDinnerParams({
      lang: "en",
      dishName: "Dal",
      rotiTotal: 6,
      hasRoti: true,
      cookName: "Sunita",
      cookSendMinutes: 16 * 60,
      toBuy: [],
      reason: "",
    });
    expect(p).toEqual(["Dal", "6", "Sunita", "4 PM", "Nothing to buy", "Planned for your family"]);
  });

  it("Hindi family message uses the Hindi fallback for the (English) reason", () => {
    const p = familyDinnerParams({
      lang: "hi",
      dishName: "दाल",
      rotiTotal: 0,
      hasRoti: false,
      cookName: null,
      cookSendMinutes: null,
      toBuy: ["टमाटर"],
      reason: "You loved it",
    });
    expect(p[1]).toBe("नहीं, चावल के साथ");
    expect(p[4]).toBe("ख़रीदना है: टमाटर");
    expect(p[5]).toBe("आपके परिवार के लिए");
    expect(p.every((v) => v.length > 0)).toBe(true);
  });

  it("says times the way people do", () => {
    expect(spokenTime(16 * 60, "en")).toBe("4 PM");
    expect(spokenTime(16 * 60 + 30, "hi")).toBe("शाम 4:30");
    expect(spokenTime(13 * 60, "hi")).toBe("दोपहर 1");
    expect(spokenTime(9 * 60, "hi")).toBe("सुबह 9");
    expect(spokenTime(0, "en")).toBe("12 AM");
  });

  it("has one button label per button action, in both languages", () => {
    for (const [name, actions] of Object.entries(BUTTON_ACTIONS)) {
      const labels = BUTTON_LABELS[name as keyof typeof BUTTON_LABELS];
      expect(labels.en).toHaveLength(actions.length);
      expect(labels.hi).toHaveLength(actions.length);
    }
  });

  it("template bodies never start or end with a variable (Meta rejects them)", () => {
    for (const langs of Object.values(TEMPLATE_BODIES)) {
      for (const body of Object.values(langs)) {
        expect(body.trim()).not.toMatch(/^\{\{\d+\}\}/);
        expect(body.trim()).not.toMatch(/\{\{\d+\}\}$/);
      }
    }
  });

  it("round-trips button payloads", () => {
    expect(parsePayload("fam_ok:abc")).toEqual({ action: "fam_ok", ref: "abc" });
    expect(parsePayload("cook_out")).toEqual({ action: "cook_out", ref: null });
  });
});

describe("messages from a plan", () => {
  it("family message carries the plan id on both buttons and no line breaks", () => {
    const msg = familyMessage({ to: "+919999900001", lang: "en", plan, dish, cook: { name: "Sunita", sendMinutes: 960 }, toBuy: [] });
    expect(msg.buttonPayloads).toEqual(["fam_ok:p1", "fam_change:p1"]);
    expect(msg.params.some((p) => p.includes("\n"))).toBe(false);
    expect(renderTemplate(msg.template, msg.lang, msg.params)).toContain("*Palak Paneer*");
  });

  it("cook notes are in Hindi and at most three", () => {
    const notes = cookNotes(plan, members, "hi");
    expect(notes).toEqual([
      `Neha के लिए: ${PLATE_NOTES.lessRoti.hi}`,
      `Chhoti के लिए: ${PLATE_NOTES.toddler.hi}`,
    ]);
    const many = { ...plan, per_person_notes: Object.fromEntries(["a", "b", "c", "d"].map((id) => [id, { roti: 1, notes: [PLATE_NOTES.lowSalt.en] }])) };
    expect(cookNotes(many, ["a", "b", "c", "d"].map((id) => ({ id, name: id })), "hi")).toHaveLength(3);
  });

  it("every plate note has a Hindi version", () => {
    for (const n of Object.values(PLATE_NOTES)) expect(plateNoteHi(n.en)).toBe(n.hi);
  });

  it("cook message: counts, Hindi dish name, three buttons", () => {
    const msg = cookMessage({ to: "+919999900002", lang: "hi", cookName: "सुनीता", plan, dish, members });
    expect(msg.template).toBe("cook_daily_menu");
    expect(msg.params.slice(0, 3)).toEqual(["सुनीता", "पालक पनीर", "7"]);
    expect(msg.params[3]).toContain(" • ");
    expect(msg.buttonPayloads).toEqual(["cook_ok:p1", "cook_out:p1", "cook_voice:p1"]);
  });

  it("rice dishes tell the cook 0 roti", () => {
    const msg = cookMessage({ to: "+91", lang: "hi", cookName: "S", plan, dish: { ...dish, has_roti: false }, members });
    expect(msg.params[2]).toBe("0");
  });

  it("voice script has the dish and the roti count", () => {
    const s = voiceScript({ lang: "hi", cookName: "सुनीता", dishNameText: "पालक पनीर", roti: 7, notes: [] });
    expect(s).toBe("नमस्ते सुनीता जी। आज रात का खाना: पालक पनीर और 7 रोटी। धन्यवाद।");
  });
});

describe("what the cook says is out", () => {
  it("splits on commas and और / and", () => {
    expect(parseItems("टमाटर, दही और प्याज़")).toEqual(["टमाटर", "दही", "प्याज़"]);
    expect(parseItems("Tomato and curd.")).toEqual(["tomato", "curd"]);
    expect(parseItems("   ")).toEqual([]);
  });

  it("knows STOP in English and Hindi", () => {
    expect(isStop("STOP")).toBe(true);
    expect(isStop("बंद")).toBe(true);
    expect(isStop("stop the paneer")).toBe(false);
  });
});

describe("when jobs run (household time)", () => {
  it("reads the household's local clock", () => {
    expect(localClock("Asia/Kolkata", ist("21:05"))).toEqual({ date: "2026-12-15", minutes: 21 * 60 + 5, weekday: 2 });
  });

  it("sends the family message between 9 and 10 PM, for tomorrow", () => {
    expect(familyMessageDue(localClock("Asia/Kolkata", ist("20:55")), times).due).toBe(false);
    expect(familyMessageDue(localClock("Asia/Kolkata", ist("21:00")), times)).toEqual({ due: true, planDate: "2026-12-16" });
    expect(familyMessageDue(localClock("Asia/Kolkata", ist("21:59")), times).due).toBe(true);
    // Too late to ask after the lock: a missed run sends nothing.
    expect(familyMessageDue(localClock("Asia/Kolkata", ist("22:00")), times).due).toBe(false);
  });

  it("silence means yes: tomorrow locks at 10 PM, today is always locked", () => {
    expect(datesToLock(localClock("Asia/Kolkata", ist("21:30")), times)).toEqual(["2026-12-15"]);
    expect(datesToLock(localClock("Asia/Kolkata", ist("22:00")), times)).toEqual(["2026-12-15", "2026-12-16"]);
  });

  it("messages the cook from 3 hours before she arrives until she arrives", () => {
    expect(cookSendMinutes(cook)).toBe(16 * 60);
    expect(cookMessageDue(localClock("Asia/Kolkata", ist("15:55")), cook).due).toBe(false);
    expect(cookMessageDue(localClock("Asia/Kolkata", ist("16:00")), cook)).toEqual({ due: true, planDate: "2026-12-15" });
    expect(cookMessageDue(localClock("Asia/Kolkata", ist("19:00")), cook).due).toBe(false);
  });

  it("never messages a cook on her day off, without her yes, or after she said no", () => {
    // 20 Dec 2026 is a Sunday (0).
    expect(cookMessageDue(localClock("Asia/Kolkata", ist("16:30", "2026-12-20")), cook)).toEqual({ due: false, why: "day_off" });
    expect(cookMessageDue(localClock("Asia/Kolkata", ist("16:30")), { ...cook, consent_given_at: null })).toEqual({ due: false, why: "no_consent" });
    expect(cookMessageDue(localClock("Asia/Kolkata", ist("16:30")), { ...cook, opted_out_at: "2026-12-10T00:00:00Z" })).toEqual({
      due: false,
      why: "opted_out",
    });
  });
});

describe("Meta webhook", () => {
  it("checks the signature on the raw body", () => {
    const body = '{"entry":[]}';
    const sig = signBody(body, "secret");
    expect(signatureMatches(body, sig, "secret")).toBe(true);
    expect(signatureMatches(body + " ", sig, "secret")).toBe(false);
    expect(signatureMatches(body, sig, "other")).toBe(false);
    expect(signatureMatches(body, null, "secret")).toBe(false);
    expect(signatureMatches(body, sig, "")).toBe(false);
  });

  it("reads template button taps, reply buttons, text and statuses", () => {
    const value = {
      messages: [
        { id: "w1", from: "919999900001", timestamp: "1766000000", type: "button", button: { payload: "fam_ok:p1", text: "OK" } },
        { id: "w2", from: "919999900002", type: "interactive", interactive: { type: "button_reply", button_reply: { id: "cook_yes:c1", title: "हाँ" } } },
        { id: "w3", from: "919999900002", type: "text", text: { body: "टमाटर" } },
        { id: "w4", from: "919999900002", type: "sticker" },
      ],
      statuses: [{ id: "s1", status: "failed", errors: [{ title: "Re-engagement message" }] }],
    };
    const r = parseMetaWebhook({ object: "whatsapp_business_account", entry: [{ id: "x", changes: [{ field: "messages", value }] }] });
    expect(r.inbound.map((m) => [m.from, m.kind, m.payload, m.text])).toEqual([
      ["+919999900001", "button", "fam_ok:p1", "OK"],
      ["+919999900002", "button", "cook_yes:c1", "हाँ"],
      ["+919999900002", "text", null, "टमाटर"],
      ["+919999900002", "other", null, null],
    ]);
    expect(r.inbound[0].at.toISOString()).toBe(new Date(1766000000 * 1000).toISOString());
    expect(r.statuses).toEqual([{ providerMessageId: "s1", status: "failed", error: "Re-engagement message" }]);
  });

  it("ignores payloads it doesn't understand", () => {
    expect(parseMetaWebhook({ nope: true })).toEqual({ inbound: [], statuses: [] });
    expect(parseMetaWebhook("x")).toEqual({ inbound: [], statuses: [] });
  });
});
