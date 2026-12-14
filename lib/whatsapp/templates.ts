// WhatsApp templates as approved by Meta, copied from the approval pack
// (https://claude.ai/artifact/LppFvAuLTTh47BEvdY8jLW). The text here is only used
// to show what was sent (dry run, message log, tests): Meta holds the real copy.
// If a template changes on Meta, change it here too.

export type Lang = "en" | "hi";
export type TemplateName = "family_tomorrow_dinner" | "cook_daily_menu" | "cook_menu_update" | "cook_intro";

export const TEMPLATE_BODIES: Record<TemplateName, Record<Lang, string>> = {
  family_tomorrow_dinner: {
    en: "Tomorrow's dinner plan: *{{1}}*\n\nRoti: {{2}}\nCook's message: goes to {{3}} at {{4}}\nKitchen: {{5}}\nNote: {{6}}\n\nTap OK or Change. No reply by 10 PM means the plan goes ahead.",
    hi: "कल रात का खाना: *{{1}}*\n\nरोटी: {{2}}\nकुक को मैसेज: {{3}} जी को {{4}} बजे\nरसोई: {{5}}\nनोट: {{6}}\n\nठीक है या बदलना है दबाएँ। रात 10 बजे तक जवाब नहीं आया तो यही बनेगा।",
  },
  cook_daily_menu: {
    hi: 'नमस्ते {{1}} जी,\nआज रात का खाना: *{{2}}* और *{{3}} रोटी*\nध्यान दें: {{4}}\n\nसब ठीक है तो "हाँ, ठीक है" दबाएँ। पूरी बात सुनने के लिए "आवाज़ में सुनें" दबाएँ।',
    en: 'Hello {{1}} ji,\nToday\'s dinner: *{{2}}* and *{{3}} roti*\nPlease note: {{4}}\n\nTap "Yes, fine" if all is good. Tap "Play voice note" to hear it.',
  },
  cook_menu_update: {
    hi: "नमस्ते {{1}} जी, आज के खाने में बदलाव हुआ है।\nअब बनाना है: *{{2}}* और *{{3}} रोटी*\nध्यान दें: {{4}}\n\nठीक है तो नीचे बटन दबाएँ।",
    en: "Hello {{1}} ji, today's dinner has changed.\nNow please make: *{{2}}* and *{{3}} roti*\nPlease note: {{4}}\n\nIf this is fine, tap the button below.",
  },
  cook_intro: {
    hi: 'नमस्ते {{1}} जी, मैं {{2}} परिवार की तरफ़ से "{{3}}" हूँ। रोज़ {{4}} बजे आपको आज का खाना यहाँ बताऊँगी, आवाज़ में भी। ठीक है?',
    en: 'Hello {{1}} ji, I am "{{3}}", writing for the {{2}} family. Every day at {{4}} I will send you today\'s dinner menu here, with a voice note too. Is that OK?',
  },
};

// Quick-reply buttons, in the order they were approved. The app attaches a
// payload to each one when sending: "<action>:<plan id>".
export const BUTTON_ACTIONS = {
  family_tomorrow_dinner: ["fam_ok", "fam_change"],
  cook_daily_menu: ["cook_ok", "cook_out", "cook_voice"],
  cook_menu_update: ["cook_ok"],
  cook_intro: ["cook_yes", "cook_no"],
} as const satisfies Record<TemplateName, readonly string[]>;

export type ButtonAction = (typeof BUTTON_ACTIONS)[TemplateName][number];

export const BUTTON_LABELS: Record<TemplateName, Record<Lang, string[]>> = {
  family_tomorrow_dinner: { en: ["OK", "Change"], hi: ["ठीक है", "बदलना है"] },
  cook_daily_menu: { hi: ["हाँ, ठीक है", "कुछ ख़त्म है", "आवाज़ में सुनें"], en: ["Yes, fine", "Something's out", "Play voice note"] },
  cook_menu_update: { hi: ["हाँ, ठीक है"], en: ["Yes, fine"] },
  cook_intro: { hi: ["हाँ", "नहीं"], en: ["Yes", "No"] },
};

export function buttonPayload(action: ButtonAction, ref: string): string {
  return `${action}:${ref}`;
}

export function parsePayload(payload: string): { action: string; ref: string | null } {
  const i = payload.indexOf(":");
  return i < 0 ? { action: payload, ref: null } : { action: payload.slice(0, i), ref: payload.slice(i + 1) || null };
}

// Meta refuses parameters with line breaks, tabs or more than 4 spaces in a row,
// and every parameter needs a value.
export function cleanParam(value: string | null | undefined, fallback: string): string {
  const v = (value ?? "").replace(/[\r\n\t]+/g, " ").replace(/ {2,}/g, " ").trim();
  return (v || fallback).slice(0, 200);
}

export function renderTemplate(name: TemplateName, lang: Lang, params: string[]): string {
  return TEMPLATE_BODIES[name][lang].replace(/\{\{(\d+)\}\}/g, (_, n) => params[Number(n) - 1] ?? "");
}

// "16:30" -> "4:30 PM" / "शाम 4:30"
export function spokenTime(minutesOfDay: number, lang: Lang): string {
  const m = ((minutesOfDay % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60);
  const min = m % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const clock = min ? `${h12}:${String(min).padStart(2, "0")}` : `${h12}`;
  if (lang === "en") return `${clock} ${h24 < 12 ? "AM" : "PM"}`;
  const part = h24 >= 4 && h24 < 12 ? "सुबह" : h24 >= 12 && h24 < 16 ? "दोपहर" : h24 >= 16 && h24 < 20 ? "शाम" : "रात";
  return `${part} ${clock}`;
}

export function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
}

// ---------------------------------------------------------------------------
// Parameters for each template. Empty values get the fallbacks from the pack.
// ---------------------------------------------------------------------------

export type FamilyDinnerInput = {
  lang: Lang;
  dishName: string;
  rotiTotal: number;
  hasRoti: boolean;
  cookName: string | null;
  cookSendMinutes: number | null; // when the cook's message goes out, minutes after midnight
  toBuy: string[];
  reason: string | null; // English only for now
};

export function familyDinnerParams(i: FamilyDinnerInput): string[] {
  const hi = i.lang === "hi";
  const roti = i.hasRoti ? String(i.rotiTotal) : hi ? "नहीं, चावल के साथ" : "None, with rice";
  const cook = i.cookName ?? (hi ? "कोई नहीं" : "nobody, no cook");
  const when = i.cookName && i.cookSendMinutes !== null ? spokenTime(i.cookSendMinutes, i.lang) : "-";
  const buy = i.toBuy.length ? `${hi ? "ख़रीदना है" : "To buy"}: ${i.toBuy.slice(0, 4).join(", ")}` : null;
  return [
    cleanParam(i.dishName, hi ? "आज का खाना" : "Dinner"),
    cleanParam(roti, "-"),
    cleanParam(cook, "-"),
    cleanParam(when, "-"),
    cleanParam(buy, hi ? "कुछ ख़रीदना नहीं" : "Nothing to buy"),
    // The planner writes reasons in English, so the Hindi version uses the fallback.
    cleanParam(hi ? null : i.reason, hi ? "आपके परिवार के लिए" : "Planned for your family"),
  ];
}

export type CookMenuInput = {
  lang: Lang;
  cookName: string;
  dishName: string;
  rotiTotal: number;
  notes: string[];
};

const NOTE_SEPARATOR = " • ";

export function cookDailyParams(i: CookMenuInput): string[] {
  const hi = i.lang === "hi";
  return [
    cleanParam(i.cookName, hi ? "दीदी" : "Didi"),
    cleanParam(i.dishName, "-"),
    String(Math.max(0, i.rotiTotal)),
    cleanParam(i.notes.slice(0, 3).join(NOTE_SEPARATOR), hi ? "कुछ ख़ास नहीं" : "Nothing special"),
  ];
}

export function cookUpdateParams(i: CookMenuInput): string[] {
  return cookDailyParams(i);
}

export function cookIntroParams(i: { lang: Lang; cookName: string; familyName: string | null; appName: string; sendMinutes: number }): string[] {
  const hi = i.lang === "hi";
  return [
    cleanParam(i.cookName, hi ? "दीदी" : "Didi"),
    cleanParam(i.familyName, hi ? "आपके" : "your"),
    cleanParam(i.appName, "Ghar Ka Menu"),
    spokenTime(i.sendMinutes, i.lang),
  ];
}
