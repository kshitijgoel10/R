"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

// The 9 PM message goes only to people who switched it on themselves.
export async function setNightlyMessage(formData: FormData) {
  const on = formData.get("on") === "1";
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return;
  // RLS lets a user update only their own app_users row.
  const { error } = await supabase
    .from("app_users")
    .update({ whatsapp_opt_in_at: on ? new Date().toISOString() : null })
    .eq("id", auth.user.id);
  if (error) console.error("setNightlyMessage failed", error.message);
  revalidatePath("/whatsapp");
}
