import "server-only";
import { todayIn } from "@/lib/planner/dates";
import { getPlan, loadPlanData } from "@/lib/planner/service";
import { createAdminClient } from "@/lib/supabase/admin";
import { whatsapp } from "@/lib/whatsapp";
import { sendOnce, windowOpen } from "@/lib/whatsapp/outbox";
import { asLang } from "./compose";
import { sendCookMenu } from "./tick";

// Product spec: a change after the cook's message has gone out sends her a short
// update (cook_menu_update). Called after every change the family makes; it
// does nothing unless today's message was already sent. Never throws: the
// family's change is saved either way.
export async function notifyCookOfChange(planId: string): Promise<void> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  try {
    const db = createAdminClient();
    const plan = await getPlan(db, planId);
    if (!plan?.cook_message_sent_at) return;

    const { data: h } = await db.from("households").select("timezone").eq("id", plan.household_id).single();
    if (plan.plan_date !== todayIn(h?.timezone ?? "Asia/Kolkata")) return;

    const { data: cook } = await db
      .from("cooks")
      .select("id, name, whatsapp_phone, language, meals, arrival_time, lead_minutes, days_off, consent_given_at, opted_out_at")
      .eq("household_id", plan.household_id)
      .not("consent_given_at", "is", null)
      .is("opted_out_at", null)
      .limit(1)
      .maybeSingle();
    if (!cook) return;

    const wa = whatsapp();
    if (plan.status === "skipped") {
      // No template says "no dinner today", so this only goes if she wrote to
      // us in the last 24 hours (a free-form message is allowed then).
      if (!(await windowOpen(db, cook.whatsapp_phone))) return;
      const hi = asLang(cook.language) === "hi";
      await sendOnce(db, wa, {
        key: `cook_update:${plan.id}:skipped`,
        householdId: plan.household_id,
        audience: "cook",
        outgoing: {
          kind: "session",
          message: {
            to: cook.whatsapp_phone,
            kind: "text",
            text: hi ? `नमस्ते ${cook.name} जी, आज रात का खाना नहीं बनेगा। सब बाहर खा रहे हैं।` : `Hello ${cook.name} ji, no dinner to cook tonight. Everyone is eating out.`,
          },
        },
      });
      return;
    }

    const data = await loadPlanData(db, plan.household_id);
    if (!data) return;
    // One update per distinct menu, so saving the same change twice sends once.
    await sendCookMenu(db, wa, {
      householdId: plan.household_id,
      cook,
      data,
      plan,
      update: true,
      key: `cook_update:${plan.id}:${plan.dish_id}:${plan.roti_total}`,
    });
  } catch (err) {
    console.error("notifyCookOfChange failed", err);
  }
}
