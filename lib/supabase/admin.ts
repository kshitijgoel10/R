import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";

// Service-role client for scheduled jobs and the WhatsApp webhook. It bypasses
// row-level security, so every query must name the household it works on.
// Never import this from a page or a server action that runs for a user.
export function createAdminClient(): SupabaseClient {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  const { NEXT_PUBLIC_SUPABASE_URL } = publicEnv();
  return createClient(NEXT_PUBLIC_SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
