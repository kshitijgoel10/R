import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { appName } from "@/lib/env";
import { normalizeIngredient } from "@/lib/planner/ingredients";
import { type PlanRow, getPlan, loadPlanData, updatePlan } from "@/lib/planner/service";
import { speak } from "@/lib/tts";
import { lastOutbound, recordInbound, reply } from "@/lib/whatsapp/outbox";
import { BUTTON_LABELS, cookIntroParams, parsePayload, renderTemplate } from "@/lib/whatsapp/templates";
import type { InboundMessage, WhatsAppProvider } from "@/lib/whatsapp/types";
import { asLang, cookNotes, dishName, isStop, parseItems, voiceScript } from "./compose";
import { cookSendMinutes } from "./schedule";

// Replies from families and cooks. Every reply here answers something they just
// sent, so it is a free-form message inside their 24-hour window, not a template.

type Cook = {
  id: string;
  household_id: string;
  name: string;
  whatsapp_phone: string;
  language: string;
  arrival_time: string;
  lead_minutes: number;
  consent_given_at: string | null;
  opted_out_at: string | null;
};

const COOK_COLUMNS = "id, household_id, name, whatsapp_phone, language, arrival_time, lead_minutes, consent_given_at, opted_out_at";

export const ASK_WHAT_IS_OUT = {
  hi: "क्या ख़त्म है? लिखकर भेजें, जैसे: टमाटर, दही",
  en: "What has run out? Type it, for example: tomatoes, curd",
};

function phoneForms(e164: string): string[] {
  const digits = e164.replace(/\D/g, "");
  return [digits, `+${digits}`];
}

function appUrl(path: string): string {
  const base = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
  return `${base}${path}`;
}

export async function handleInbound(db: SupabaseClient, wa: WhatsAppProvider, m: InboundMessage): Promise<string> {
  const forms = phoneForms(m.from);
  const { data: cooks, error: cErr } = await db.from("cooks").select(COOK_COLUMNS).in("whatsapp_phone", forms);
  if (cErr) throw cErr;
  if (cooks && cooks.length > 0) return handleCook(db, wa, m, cooks as Cook[]);

  const { data: users, error: uErr } = await db
    .from("app_users")
    .select("id, household_id, phone")
    .in("phone", forms)
    .limit(1);
  if (uErr) throw uErr;
  if (users && users.length > 0) return handleFamily(db, wa, m, users[0] as { id: string; household_id: string });

  // Unknown number: record it, say nothing.
  await recordInbound(db, { inbound: m, householdId: null, audience: "family" });
  return "unknown_sender";
}

// ---------------------------------------------------------------------------
// Family
// ---------------------------------------------------------------------------

async function familyPlan(db: SupabaseClient, householdId: string, ref: string | null): Promise<PlanRow | null> {
  if (!ref) return null;
  const plan = await getPlan(db, ref).catch(() => null);
  return plan && plan.household_id === householdId ? plan : null;
}

async function handleFamily(
  db: SupabaseClient,
  wa: WhatsAppProvider,
  m: InboundMessage,
  user: { id: string; household_id: string },
): Promise<string> {
  const hid = user.household_id;
  if (!(await recordInbound(db, { inbound: m, householdId: hid, audience: "family" }))) return "duplicate";
  const { data: h } = await db.from("households").select("language").eq("id", hid).single();
  const lang = asLang(h?.language);
  const send = (text: string) => reply(db, wa, { inbound: m, householdId: hid, audience: "family", message: { to: m.from, kind: "text", text } });

  if (m.kind === "text" && isStop(m.text)) {
    await db.from("app_users").update({ whatsapp_opt_in_at: null }).eq("id", user.id);
    await send(lang === "hi" ? "ठीक है, अब रात के मैसेज नहीं आएँगे। ऐप में फिर से चालू कर सकते हैं।" : "Done. No more nightly messages. You can switch them back on in the app.");
    return "family_stop";
  }

  const { action, ref } = m.kind === "button" && m.payload ? parsePayload(m.payload) : { action: null, ref: null };
  const changeLink = appUrl("/?change=1");

  if (action === "fam_ok") {
    const plan = await familyPlan(db, hid, ref);
    if (plan && plan.status === "draft") {
      const data = await loadPlanData(db, hid);
      if (data) await updatePlan(db, data, plan, { status: "confirmed", confirmed_by: "user" });
      await db.from("plan_events").insert({ household_id: hid, plan_id: plan.id, kind: "approved", data: { by: "user", via: "whatsapp" } });
    }
    await send(lang === "hi" ? "ठीक है, कल यही बनेगा।" : "Done. That's tomorrow's dinner.");
    return "family_ok";
  }
  if (action === "fam_change") {
    await send(lang === "hi" ? `यहाँ बदलें: ${changeLink}` : `Change it here: ${changeLink}`);
    return "family_change";
  }
  // Free text or voice. Understanding "kal rajma nahi" is for later; for now,
  // point them to the app.
  await send(lang === "hi" ? `कल का खाना बदलने के लिए: ${changeLink}` : `To change tomorrow's dinner: ${changeLink}`);
  return "family_other";
}

// ---------------------------------------------------------------------------
// Cook
// ---------------------------------------------------------------------------

async function cookPlan(db: SupabaseClient, cooks: Cook[], ref: string | null): Promise<{ cook: Cook; plan: PlanRow } | null> {
  if (!ref) return null;
  const plan = await getPlan(db, ref).catch(() => null);
  if (!plan) return null;
  const cook = cooks.find((c) => c.household_id === plan.household_id);
  return cook ? { cook, plan } : null;
}

// A cook can work for two families. A tap carries the plan or cook id; for typed
// text, the family whose message she got last.
async function whichCook(db: SupabaseClient, cooks: Cook[], m: InboundMessage, ref: string | null): Promise<Cook> {
  const byId = ref ? cooks.find((c) => c.id === ref) : undefined;
  if (byId) return byId;
  if (cooks.length === 1) return cooks[0];
  const last = await lastOutbound(db, m.from);
  if (last) {
    const { data } = await db.from("messages").select("household_id").eq("idempotency_key", last.idempotency_key).single();
    const c = cooks.find((x) => x.household_id === data?.household_id);
    if (c) return c;
  }
  return cooks[0];
}

async function sendIntro(db: SupabaseClient, wa: WhatsAppProvider, m: InboundMessage, cook: Cook) {
  const lang = asLang(cook.language);
  const { data: h } = await db.from("households").select("name").eq("id", cook.household_id).single();
  const text = renderTemplate(
    "cook_intro",
    lang,
    cookIntroParams({ lang, cookName: cook.name, familyName: h?.name ?? null, appName: appName(), sendMinutes: cookSendMinutes(cook) }),
  );
  const [yes, no] = BUTTON_LABELS.cook_intro[lang];
  await reply(db, wa, {
    inbound: m,
    householdId: cook.household_id,
    audience: "cook",
    message: { to: m.from, kind: "buttons", text, buttons: [{ id: `cook_yes:${cook.id}`, title: yes }, { id: `cook_no:${cook.id}`, title: no }] },
  });
}

async function handleCook(db: SupabaseClient, wa: WhatsAppProvider, m: InboundMessage, cooks: Cook[]): Promise<string> {
  const { action, ref } = m.kind === "button" && m.payload ? parsePayload(m.payload) : { action: null, ref: null };
  const withPlan = await cookPlan(db, cooks, ref);
  const cook = withPlan?.cook ?? (await whichCook(db, cooks, m, ref));
  if (!(await recordInbound(db, { inbound: m, householdId: cook.household_id, audience: "cook" }))) return "duplicate";

  const lang = asLang(cook.language);
  const send = (text: string, n = 0) =>
    reply(db, wa, { inbound: m, householdId: cook.household_id, audience: "cook", message: { to: m.from, kind: "text", text }, n });

  if (action === "cook_yes") {
    await db.from("cooks").update({ consent_given_at: new Date().toISOString(), opted_out_at: null }).eq("id", cook.id);
    await send(lang === "hi" ? "धन्यवाद! रोज़ आपको खाना यहाँ बताया जाएगा।" : "Thank you! You'll get the menu here every day.");
    return "cook_consent";
  }
  if (action === "cook_no" || (m.kind === "text" && isStop(m.text))) {
    await db.from("cooks").update({ consent_given_at: null, opted_out_at: new Date().toISOString() }).eq("id", cook.id);
    await send(lang === "hi" ? "ठीक है, अब आपको मैसेज नहीं आएँगे।" : "Okay, you won't get any more messages.");
    return "cook_opt_out";
  }

  // She wrote first (from the family's QR code or link), or wrote again after
  // saying no: ask once for her yes.
  if (!cook.consent_given_at) {
    await sendIntro(db, wa, m, cook);
    return "cook_intro";
  }

  if (action === "cook_ok" && withPlan) {
    await db.from("plan_events").insert({ household_id: cook.household_id, plan_id: withPlan.plan.id, kind: "cook_ok", data: {} });
    await send(lang === "hi" ? "धन्यवाद!" : "Thank you!");
    return "cook_ok";
  }
  if (action === "cook_out") {
    await send(ASK_WHAT_IS_OUT[lang]);
    return "cook_ask_out";
  }
  if (action === "cook_voice" && withPlan) {
    return sendVoice(db, wa, m, cook, withPlan.plan);
  }

  // Typed text right after we asked what's out: those are the items.
  if (m.kind === "text" && m.text) {
    const last = await lastOutbound(db, m.from);
    const asked = last && (last.payload?.text === ASK_WHAT_IS_OUT.hi || last.payload?.text === ASK_WHAT_IS_OUT.en);
    if (asked) {
      const items = parseItems(m.text);
      if (items.length === 0) return "cook_text_ignored";
      await recordOutOf(db, cook.household_id, items);
      await send(lang === "hi" ? `ठीक है, परिवार को बता दिया: ${items.join(", ")}` : `Okay, the family will know: ${items.join(", ")}`);
      return "cook_out_of";
    }
  }
  if (m.kind === "audio") {
    await send(lang === "hi" ? "कृपया लिखकर भेजें।" : "Please type it.");
    return "cook_audio";
  }
  return "cook_text_ignored";
}

export async function recordOutOf(db: SupabaseClient, householdId: string, items: string[]) {
  const { data: open } = await db.from("shopping_items").select("item").eq("household_id", householdId).eq("done", false);
  const have = new Set((open ?? []).map((r) => String(r.item).toLowerCase()));
  const { error: pErr } = await db
    .from("pantry_signals")
    // The planner reads catalogue names ("curd"); the shopping list keeps her words ("दही").
    .insert(items.map((item) => ({ household_id: householdId, item: normalizeIngredient(item), state: "out", source: "cook_reply" })));
  if (pErr) throw pErr;
  const fresh = items.filter((i) => !have.has(i));
  if (fresh.length) {
    const { error } = await db.from("shopping_items").insert(fresh.map((item) => ({ household_id: householdId, item })));
    if (error) throw error;
  }
  await db.from("plan_events").insert({ household_id: householdId, kind: "cook_out_of", data: { items } });
}

async function sendVoice(db: SupabaseClient, wa: WhatsAppProvider, m: InboundMessage, cook: Cook, plan: PlanRow): Promise<string> {
  const lang = asLang(cook.language);
  const data = await loadPlanData(db, cook.household_id);
  const dish = data?.dishes.find((d) => d.id === plan.dish_id);
  if (!data || !dish) return "cook_voice_no_plan";
  const script = voiceScript({
    lang,
    cookName: cook.name,
    dishNameText: dishName(dish, lang),
    roti: dish.has_roti ? (plan.roti_total ?? 0) : 0,
    notes: cookNotes(plan, data.members, lang),
  });
  const speech = await speak(script, lang);
  if (!speech) {
    await reply(db, wa, {
      inbound: m,
      householdId: cook.household_id,
      audience: "cook",
      message: { to: m.from, kind: "text", text: lang === "hi" ? `आवाज़ अभी नहीं भेज पाए। ${script}` : `Couldn't make the voice note. ${script}` },
    });
    return "cook_voice_text";
  }
  await reply(db, wa, {
    inbound: m,
    householdId: cook.household_id,
    audience: "cook",
    message: { to: m.from, kind: "audio", audio: speech.audio, mimeType: speech.mimeType },
  });
  return "cook_voice";
}
