// Turns a plan into the words of each WhatsApp message. Pure, for tests.

import { plateNoteHi } from "@/lib/planner/plates";
import type { PlannerDish } from "@/lib/planner/types";
import {
  type Lang,
  BUTTON_ACTIONS,
  buttonPayload,
  cookDailyParams,
  familyDinnerParams,
} from "@/lib/whatsapp/templates";
import type { TemplateMessage } from "@/lib/whatsapp/types";

export type PlanForMessage = {
  id: string;
  dish_id: string | null;
  roti_total: number | null;
  reason: string | null;
  per_person_notes: Record<string, { roti: number | null; notes: string[] }>;
};

export type MemberName = { id: string; name: string };

export function asLang(v: string | null | undefined): Lang {
  return v === "hi" ? "hi" : "en";
}

export function dishName(dish: Pick<PlannerDish, "name_en" | "name_hi">, lang: Lang): string {
  return lang === "hi" ? dish.name_hi : dish.name_en;
}

// Up to three notes for the cook, one per person who needs something different.
export function cookNotes(plan: PlanForMessage, members: MemberName[], lang: Lang): string[] {
  const out: string[] = [];
  for (const m of members) {
    for (const note of plan.per_person_notes[m.id]?.notes ?? []) {
      const hi = plateNoteHi(note);
      out.push(lang === "hi" && hi ? `${m.name} के लिए: ${hi}` : `${m.name}: ${note}`);
    }
  }
  return out.slice(0, 3);
}

export function familyMessage(args: {
  to: string;
  lang: Lang;
  plan: PlanForMessage;
  dish: PlannerDish;
  cook: { name: string; sendMinutes: number } | null;
  toBuy: string[];
  headerImageUrl?: string;
}): TemplateMessage {
  const { plan, dish, lang } = args;
  return {
    to: args.to,
    template: "family_tomorrow_dinner",
    lang,
    params: familyDinnerParams({
      lang,
      dishName: dishName(dish, lang),
      rotiTotal: plan.roti_total ?? 0,
      hasRoti: dish.has_roti,
      cookName: args.cook?.name ?? null,
      cookSendMinutes: args.cook?.sendMinutes ?? null,
      toBuy: args.toBuy,
      reason: plan.reason,
    }),
    buttonPayloads: BUTTON_ACTIONS.family_tomorrow_dinner.map((a) => buttonPayload(a, plan.id)),
    headerImageUrl: args.headerImageUrl,
  };
}

export function cookMessage(args: {
  to: string;
  lang: Lang;
  cookName: string;
  plan: PlanForMessage;
  dish: PlannerDish;
  members: MemberName[];
  update?: boolean;
}): TemplateMessage {
  const { plan, dish, lang } = args;
  const template = args.update ? "cook_menu_update" : "cook_daily_menu";
  return {
    to: args.to,
    template,
    lang,
    params: cookDailyParams({
      lang,
      cookName: args.cookName,
      dishName: dishName(dish, lang),
      rotiTotal: dish.has_roti ? (plan.roti_total ?? 0) : 0,
      notes: cookNotes(plan, args.members, lang),
    }),
    buttonPayloads: BUTTON_ACTIONS[template].map((a) => buttonPayload(a, plan.id)),
  };
}

// What the voice note says. Short, the same facts as the text.
export function voiceScript(args: { lang: Lang; cookName: string; dishNameText: string; roti: number; notes: string[] }): string {
  if (args.lang === "hi") {
    const roti = args.roti > 0 ? ` और ${args.roti} रोटी` : "";
    const notes = args.notes.length ? ` ध्यान दें: ${args.notes.join("। ")}।` : "";
    return `नमस्ते ${args.cookName} जी। आज रात का खाना: ${args.dishNameText}${roti}।${notes} धन्यवाद।`;
  }
  const roti = args.roti > 0 ? ` and ${args.roti} roti` : "";
  const notes = args.notes.length ? ` Please note: ${args.notes.join(". ")}.` : "";
  return `Hello ${args.cookName} ji. Today's dinner: ${args.dishNameText}${roti}.${notes} Thank you.`;
}

// "टमाटर, दही और प्याज़" -> ["टमाटर", "दही", "प्याज़"]
export function parseItems(text: string): string[] {
  const parts = text
    .split(/[,،،\n;]|\s+(?:और|aur|and|&)\s+/i)
    .map((s) => s.replace(/^[\s\-•*.]+|[\s.!।]+$/g, "").trim())
    .filter((s) => s.length > 0 && s.length <= 40);
  return [...new Set(parts.map((s) => s.toLowerCase()))].slice(0, 10);
}

export const STOP_WORDS = ["stop", "बंद", "बंद करो", "band", "band karo", "unsubscribe"];

export function isStop(text: string | null): boolean {
  return text !== null && STOP_WORDS.includes(text.trim().toLowerCase());
}
